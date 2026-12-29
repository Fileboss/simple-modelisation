import { renderAsync } from '@resvg/resvg-js';
import { pngScale } from '@simple-modelisation/model/svg/png-scale.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fontCharacters } from './font-characters.ts';
import { ToolError } from './mcp-error.ts';

/** The longest side of the image an agent is shown: what models read without shrinking it again. */
export const MAX_SHOWN_SIDE = 2000;
/** Images waiting to be drawn, past which a new one is refused. */
const MAX_WAITING = 8;
// Past these a Diagram takes seconds to draw, while others wait, and nobody could read it.
const MAX_TEXT = 50_000;
const MAX_SVG = 2_000_000;

// The server's own fonts, never the machine's: the same image everywhere, and the
// Docker image has none. Inter only draws what Roboto lacks: arrows, check marks.
const FONT_FILES = [
	'Roboto_400Regular.ttf',
	'Roboto_400Regular_Italic.ttf',
	'Roboto_600SemiBold.ttf',
	'Roboto_700Bold.ttf',
	'Inter_400Regular.ttf'
].map((file) => fileURLToPath(new URL(`../fonts/${file}`, import.meta.url)));

/** What the fonts can draw, read at the first PNG. */
let drawable: Set<number> | undefined;

/** The characters of `text` that show as an empty box, each once. */
function missing(text: string): string[] {
	drawable ??= new Set(FONT_FILES.flatMap((file) => [...fontCharacters(readFileSync(file))]));
	return [...new Set(text)].filter(
		// Controls, joiners and variation selectors draw nothing by themselves.
		(c) => !drawable!.has(c.codePointAt(0)!) && !/[\p{C}\s\p{Variation_Selector}]/u.test(c)
	);
}

let waiting = 0;
let last: Promise<unknown> = Promise.resolve();

/** Runs `draw` after the ones before it: a large image takes tens of megabytes. */
async function inTurn<T>(draw: () => Promise<T>): Promise<T> {
	if (waiting >= MAX_WAITING) throw new ToolError('The server is busy: try again later.');
	waiting++;
	const turn = last.then(draw);
	last = turn.catch(() => undefined);
	try {
		return await turn;
	} finally {
		waiting--;
	}
}

async function render(svg: string, scale: number): Promise<Buffer> {
	const image = await renderAsync(svg, {
		font: {
			loadSystemFonts: false,
			fontFiles: FONT_FILES,
			defaultFontFamily: 'Roboto',
			sansSerifFamily: 'Roboto'
		},
		fitTo: { mode: 'zoom', value: scale }
	});
	return image.asPng();
}

/**
 * A Diagram's SVG as PNG: `full` as sharp as the app's own export, `shown` small
 * enough for an agent to look at (the same image when it already is), and what
 * the agent should know of them.
 */
export async function drawPng(
	svg: string
): Promise<{ shown: Buffer; full: Buffer; notes: string[] }> {
	const text = svg.replace(/<[^>]*>/g, '');
	if (svg.length > MAX_SVG || text.length > MAX_TEXT) {
		throw new ToolError('Too large to draw as PNG: use svg.');
	}
	const [, width, height] = /^<svg [^>]*?width="([\d.]+)" height="([\d.]+)"/.exec(svg) ?? [];
	const frame = { width: Number(width), height: Number(height) };
	const fullScale = pngScale(frame);
	const shownScale = Math.min(fullScale, MAX_SHOWN_SIDE / Math.max(frame.width, frame.height));
	// Thinner than a pixel once reduced: elements very far apart.
	if (!(Math.min(frame.width, frame.height) * shownScale >= 1)) {
		throw new ToolError('Too spread out to draw as PNG: bring its elements closer, or use svg.');
	}
	return inTurn(async () => {
		const full = await render(svg, fullScale);
		const shown = shownScale === fullScale ? full : await render(svg, shownScale);
		const notes = [];
		if (shownScale < 0.7) {
			notes.push(
				`Shown at ${Math.max(1, Math.round(shownScale * 100))}% of its size: small text may be hard to read. The link has it larger.`
			);
		}
		const boxes = missing(text);
		if (boxes.length) {
			notes.push(
				`These show as empty boxes in the PNG only, the Diagram and its SVG have them: ${boxes.slice(0, 20).join(' ')}${boxes.length > 20 ? ' …' : ''}`
			);
		}
		return { shown, full, notes };
	});
}
