import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** Where exported images are fetched, followed by their token. */
export const IMAGE_PATH = '/exports/';
/** How long a link works. */
export const LINK_MINUTES = 15;

/** The most of a Diagram's name kept for its file's, in characters. */
const MAX_NAME = 100;

const CONTENT_TYPES = { svg: 'image/svg+xml', png: 'image/png' };
export type ImageFormat = keyof typeof CONTENT_TYPES;

type Image = { name: string; format: ImageFormat; data: Buffer };

/**
 * Exported images waiting to be fetched, in memory: each has an address nobody
 * can guess, which says nothing of its Project (a Project's id lets anyone edit
 * it) and stops working after LINK_MINUTES. Past `maxBytes` the oldest go first.
 */
export class ImageLinks {
	/** In the order they were added. */
	readonly #images = new Map<string, Image>();
	#bytes = 0;
	readonly #maxBytes: number;

	constructor(maxBytes = 64 * 1024 * 1024) {
		this.#maxBytes = maxBytes;
	}

	/** The path of each image, in order; null when they do not fit together. */
	add(images: { name: string; format: ImageFormat; data: string | Buffer }[]): string[] | null {
		const added = images.map(({ name, format, data }) => ({
			// Not a slice, which would keep all of a very long name, out of `maxBytes`.
			name: [...name.slice(0, 2 * MAX_NAME)].slice(0, MAX_NAME).join(''),
			format,
			data: typeof data === 'string' ? Buffer.from(data) : data
		}));
		const size = added.reduce((sum, image) => sum + image.data.byteLength, 0);
		if (size > this.#maxBytes) return null;
		for (const token of this.#images.keys()) {
			if (this.#bytes + size <= this.#maxBytes) break;
			this.#remove(token);
		}
		return added.map((image) => {
			const token = randomBytes(16).toString('hex');
			this.#images.set(token, image);
			this.#bytes += image.data.byteLength;
			setTimeout(() => this.#remove(token), LINK_MINUTES * 60_000).unref();
			return `${IMAGE_PATH}${token}.${image.format}`;
		});
	}

	#remove(token: string) {
		const image = this.#images.get(token);
		if (!image) return;
		this.#images.delete(token);
		this.#bytes -= image.data.byteLength;
	}

	/** Answers a request under IMAGE_PATH. */
	serve(pathname: string, request: IncomingMessage, response: ServerResponse) {
		if (request.method !== 'GET' && request.method !== 'HEAD') {
			response.writeHead(405, { Allow: 'GET, HEAD' }).end();
			return;
		}
		const [, token, format] =
			/^([0-9a-f]{32})\.(svg|png)$/.exec(pathname.slice(IMAGE_PATH.length)) ?? [];
		const image = this.#images.get(token);
		if (!image || image.format !== format) {
			response
				.writeHead(404, {
					'Content-Type': 'text/plain; charset=utf-8',
					'Cache-Control': 'no-store'
				})
				.end('This link no longer works: export the Diagram again.');
			return;
		}
		response
			.writeHead(200, {
				'Content-Type': CONTENT_TYPES[image.format],
				'Content-Length': image.data.byteLength,
				'Content-Disposition': `inline; filename*=UTF-8''${headerText(`${image.name}.${image.format}`)}`,
				'Cache-Control': 'private, no-store',
				// Opened on its own, an SVG is a page of the app's origin: it may run and load nothing.
				'Content-Security-Policy':
					"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox"
			})
			.end(request.method === 'HEAD' ? undefined : image.data);
	}
}

/** A file name for a header, as RFC 5987 writes it. */
const headerText = (text: string) =>
	encodeURIComponent(text.toWellFormed()).replace(
		/['()*]/g,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
	);
