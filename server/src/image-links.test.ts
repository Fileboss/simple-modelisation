import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageLinks, LINK_MINUTES } from './image-links.ts';

/** The status and headers a link answers. */
function answer(links: ImageLinks, path: string) {
	const answered = { code: 0, headers: {} as Record<string, string> };
	const response = {
		writeHead: (code: number, headers: Record<string, string>) => {
			Object.assign(answered, { code, headers });
			return response;
		},
		end: () => response
	};
	links.serve(path, { method: 'GET' } as IncomingMessage, response as unknown as ServerResponse);
	return answered;
}
const status = (links: ImageLinks, path: string) => answer(links, path).code;

describe('ImageLinks', () => {
	afterEach(() => void vi.useRealTimers());

	it('forgets an image after a while', () => {
		vi.useFakeTimers();
		const links = new ImageLinks();
		const [path] = links.add([{ name: 'a', format: 'svg', data: '<svg/>' }])!;
		vi.advanceTimersByTime(LINK_MINUTES * 60_000 - 1);
		expect(status(links, path)).toBe(200);
		vi.advanceTimersByTime(1);
		expect(status(links, path)).toBe(404);
	});

	it('drops the oldest images to make room, and refuses what would never fit', () => {
		const links = new ImageLinks(10);
		const image = (size: number) => ({ name: 'a', format: 'svg' as const, data: 'x'.repeat(size) });
		const [first, second] = links.add([image(4), image(4)])!;
		const [third] = links.add([image(5)])!;
		expect([first, second, third].map((path) => status(links, path))).toEqual([404, 200, 200]);
		expect(links.add([image(6), image(5)])).toBeNull();
		expect(status(links, third)).toBe(200);
	});

	it('keeps the start of a very long name only', () => {
		const links = new ImageLinks();
		// An emoji is two UTF-16 units, never cut in half.
		const [path] = links.add([
			{ name: `a${'😀'.repeat(1_000_000)}`, format: 'svg', data: '<svg/>' }
		])!;
		const { code, headers } = answer(links, path);
		expect(code).toBe(200);
		expect(decodeURIComponent(headers['Content-Disposition'])).toBe(
			`inline; filename*=UTF-8''a${'😀'.repeat(99)}.svg`
		);
	});
});
