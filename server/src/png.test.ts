import { expect, it } from 'vitest';
import { drawPng } from './png.ts';

const svg = (text: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40" viewBox="0 0 200 40" font-family="system-ui, sans-serif"><text x="10" y="20" font-size="14">${text}</text></svg>`;

it('draws text with its own fonts, arrows too, and says which text they lack', async () => {
	const [blank, latin, arrow, box] = await Promise.all(
		['', 'Été', '→', '日'].map((t) => drawPng(svg(t)))
	);
	expect(latin.full.equals(blank.full)).toBe(false);
	expect(arrow.full.equals(blank.full)).toBe(false);
	// Neither is the empty box of a missing glyph.
	expect(arrow.full.equals(box.full)).toBe(false);
	expect([latin, arrow, box].map(({ notes }) => notes.length)).toEqual([0, 0, 1]);
	// Each symbol the fonts lack is named, the others are not.
	const { notes } = await drawPng(svg('Go 🚀 ⚙️ ✔ ✓ ≥ é日'));
	expect(notes).toEqual([expect.stringMatching(/: 🚀 ⚙ ✔ 日$/)]);
});

it('refuses new images while too many wait, then draws again', async () => {
	const results = await Promise.allSettled(Array.from({ length: 10 }, () => drawPng(svg('a'))));
	expect(results.filter((r) => r.status === 'rejected')).toHaveLength(2);
	await expect(drawPng(svg('a'))).resolves.toBeDefined();
	// A drawing that fails does not hold the ones after it.
	await expect(drawPng(svg('<broken'))).rejects.toThrow();
	await expect(drawPng(svg('a'))).resolves.toBeDefined();
});

it('refuses a Diagram that would take seconds to draw', async () => {
	await expect(drawPng(svg('a'.repeat(50_001)))).rejects.toThrow('Too large');
});
