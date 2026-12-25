/*
 * Colors a text can be read in, by the contrast WCAG 2 measures. Brands choose theirs for
 * a logo, not for 11px letters: Android's green is at 1.8:1 on white.
 */

/** The least contrast of a text with what is behind it (WCAG 2, level AA). */
export const READABLE = 4.5;

const WHITE = '#ffffff';
const DARK = '#1d1b22';

type Rgb = [number, number, number];

function parse(hex: string): Rgb | null {
	const digits = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex)?.[1];
	if (!digits) return null;
	const long = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
	return [0, 2, 4].map((at) => parseInt(long.slice(at, at + 2), 16)) as Rgb;
}

const format = (rgb: Rgb) =>
	`#${rgb.map((v) => Math.floor(v).toString(16).padStart(2, '0')).join('')}`;

function luminance(rgb: Rgb): number {
	const [r, g, b] = rgb.map((v) => {
		const s = v / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast of two hex colors, from 1 (the same) to 21; 1 when one is not a hex color. */
export function contrast(a: string, b: string): number {
	const [first, second] = [parse(a), parse(b)];
	if (!first || !second) return 1;
	const [light, dark] = [luminance(first), luminance(second)].sort((x, y) => y - x);
	return (light + 0.05) / (dark + 0.05);
}

const inks = new Map<string, string>();

/** `color` as a text on white: as it is when it can be read, else darkened, its hue kept. */
export function inkOf(color: string): string {
	const known = inks.get(color);
	if (known) return known;
	const rgb = parse(color);
	if (!rgb) return color;
	let ink = color;
	for (let kept = 0.98; contrast(ink, WHITE) < READABLE; kept -= 0.02) {
		ink = format(rgb.map((v) => v * kept) as Rgb);
	}
	inks.set(color, ink);
	return ink;
}

/** The color of a text on `background`: white when it can be read there, else the better of white and dark. */
export function inkOn(background: string): string {
	const white = contrast(WHITE, background);
	return white >= READABLE || white >= contrast(DARK, background) ? WHITE : DARK;
}
