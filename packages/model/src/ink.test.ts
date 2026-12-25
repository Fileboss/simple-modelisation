import { describe, expect, it } from 'vitest';
import { contrast, inkOf, inkOn, READABLE } from './ink.ts';
import { FLOW_COLORS, RUNTIME_LOOKS, SKIN_LOOKS, TYPE_LOOKS } from './looks.ts';

describe('ink', () => {
	it('measures the contrast WCAG does', () => {
		expect(contrast('#000', '#ffffff')).toBeCloseTo(21, 1);
		expect(contrast('#767676', '#fff')).toBeCloseTo(4.54, 2);
	});

	it('makes every color of the catalog readable as a text on white', () => {
		const colors = [
			...Object.values(FLOW_COLORS),
			...Object.values(TYPE_LOOKS).map((look) => look.color),
			...Object.values(RUNTIME_LOOKS).map((look) => look.color),
			...Object.values(SKIN_LOOKS).map((look) => look.color)
		];
		expect(colors.length).toBeGreaterThan(50);
		expect(colors.filter((color) => contrast(inkOf(color), '#fff') < READABLE)).toEqual([]);
	});

	it('leaves a readable color as it is, and one it cannot read', () => {
		expect(inkOf('#2563eb')).toBe('#2563eb');
		expect(inkOf('tomato')).toBe('tomato');
	});

	it('keeps the hue: green stays green', () => {
		const [r, g, b] = [1, 3, 5].map((at) => parseInt(inkOf('#3ddc84').slice(at, at + 2), 16));
		expect(g).toBeGreaterThan(b);
		expect(b).toBeGreaterThan(r);
	});

	it('writes in dark on a light color, in white on a dark one', () => {
		expect(inkOn('#ca8a04')).toBe('#1d1b22');
		expect(inkOn('#7c3aed')).toBe('#ffffff');
	});
});
