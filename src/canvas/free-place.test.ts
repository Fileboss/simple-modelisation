import { describe, expect, it } from 'vitest';
import { freePlace } from './free-place';
import type { Box } from './geometry';

const SIZE = { width: 150, height: 60 };

describe('the free place of a new element', () => {
	it('is the centre when nothing is there', () => {
		expect(freePlace({ x: 100, y: 100 }, SIZE, [])).toEqual({ x: 25, y: 70, ...SIZE });
	});

	it('puts several added in a row side by side, none over another', () => {
		const boxes: Box[] = [];
		for (let i = 0; i < 8; i++) boxes.push(freePlace({ x: 0, y: 0 }, SIZE, boxes));
		for (const [i, a] of boxes.entries()) {
			for (const b of boxes.slice(i + 1)) {
				const apart =
					Math.abs(a.x - b.x) >= SIZE.width + 24 || Math.abs(a.y - b.y) >= SIZE.height + 24;
				expect(apart).toBe(true);
			}
		}
		expect(Math.max(...boxes.map((b) => Math.hypot(b.x, b.y)))).toBeLessThan(400);
	});

	it('is the centre when there is no room at all', () => {
		const everywhere = { x: -1e5, y: -1e5, width: 2e5, height: 2e5 };
		expect(freePlace({ x: 0, y: 0 }, SIZE, [everywhere])).toEqual({ x: -75, y: -30, ...SIZE });
	});
});
