import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageLinks, LINK_MINUTES } from './image-links.ts';

/** The status a link answers. */
function status(links: ImageLinks, path: string): number {
	let code = 0;
	const response = {
		writeHead: (given: number) => {
			code = given;
			return response;
		},
		end: () => response
	};
	links.serve(path, { method: 'GET' } as IncomingMessage, response as unknown as ServerResponse);
	return code;
}

describe('ImageLinks', () => {
	afterEach(() => void vi.useRealTimers());

	it('forgets an image after a while', () => {
		vi.useFakeTimers();
		const links = new ImageLinks();
		const [path] = links.add([{ name: 'a', svg: '<svg/>' }])!;
		vi.advanceTimersByTime(LINK_MINUTES * 60_000 - 1);
		expect(status(links, path)).toBe(200);
		vi.advanceTimersByTime(1);
		expect(status(links, path)).toBe(404);
	});

	it('drops the oldest images to make room, and refuses what would never fit', () => {
		const links = new ImageLinks(10);
		const image = (size: number) => ({ name: 'a', svg: 'x'.repeat(size) });
		const [first, second] = links.add([image(4), image(4)])!;
		const [third] = links.add([image(5)])!;
		expect([first, second, third].map((path) => status(links, path))).toEqual([404, 200, 200]);
		expect(links.add([image(6), image(5)])).toBeNull();
		expect(status(links, third)).toBe(200);
	});
});
