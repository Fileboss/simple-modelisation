import type { MeasureText } from '../label-placement.ts';
import {
	NOTE_FONT_SIZE,
	NOTE_INSET,
	NOTE_LINE_HEIGHT,
	noteLines,
	noteSize,
	type Size
} from '../layout.ts';
import { AREA_LOOKS, NOTE_LOOKS } from '../looks.ts';
import type { Box } from '../geometry.ts';
import type { AreaNode, DiagramNode } from '../project.ts';

// The canvas styles (index.css), so that images look like the screen.
export const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";
export const TEXT = '#1d1b22';

/**
 * `sizeOf`, but a Note is as high as its text takes in the image, whatever the
 * canvas measured or the model estimated: its text never leaves its paper.
 */
export const withNotePaper =
	(sizeOf: (node: DiagramNode) => Size, measure?: MeasureText) =>
	(node: DiagramNode): Size => {
		const size = sizeOf(node);
		return node.type === 'note' ? noteSize(String(node.text ?? ''), size.width, measure) : size;
	};

/** A Note as the canvas draws it: paper in its color, its text wrapped; `box` as `withNotePaper` sizes it. */
export function noteShape(note: DiagramNode, box: Box, measure?: MeasureText): string {
	const look = own(NOTE_LOOKS, note.color) ?? NOTE_LOOKS.yellow;
	const lines = noteLines(String(note.text ?? ''), box.width, measure);
	const middle = box.y + NOTE_INSET + NOTE_LINE_HEIGHT / 2;
	return [
		`<rect x="${box.x + 0.5}" y="${box.y + 0.5}" width="${box.width - 1}" height="${box.height - 1}" rx="4" fill="${look.paper}" stroke="${look.edge}"/>`,
		...lines.map(
			(line, i) =>
				`<text x="${box.x + NOTE_INSET}" y="${middle + i * NOTE_LINE_HEIGHT}" font-size="${NOTE_FONT_SIZE}" fill="#3f3a2e" dy="0.35em">${escape(line)}</text>`
		)
	].join('');
}

/** An Area as the canvas draws it: its light color, its label at the top left. */
export function areaShape(area: AreaNode): string {
	const look = own(AREA_LOOKS, area.color) ?? AREA_LOOKS.blue;
	const { x, y, width, height, label } = area;
	// Cut with an ellipsis as on the canvas, its width guessed.
	const room = Math.max(1, Math.floor((width - 20) / 7.2));
	const characters = [...label];
	const shown =
		characters.length > room ? `${characters.slice(0, Math.max(0, room - 1)).join('')}…` : label;
	const text = label
		? `<text x="${x + 10}" y="${y + 16}" font-size="13" font-weight="600" fill="${look.text}" dy="0.35em">${escape(shown)}</text>`
		: '';
	return `<rect x="${x + 0.75}" y="${y + 0.75}" width="${Math.max(0, width - 1.5)}" height="${Math.max(0, height - 1.5)}" rx="10" fill="${look.fill}" stroke="${look.edge}" stroke-width="1.5"/>${text}`;
}

/**
 * A catalog entry by a key from the document: its own entries only. Peers can
 * write any value, and `constructor` or `__proto__` must not read what every
 * object inherits.
 */
export function own<T>(catalog: Record<string, T>, key: unknown): T | undefined {
	return typeof key === 'string' && Object.hasOwn(catalog, key) ? catalog[key] : undefined;
}

export function bounds(boxes: Box[]): Box {
	if (boxes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
	const left = Math.min(...boxes.map((b) => b.x));
	const top = Math.min(...boxes.map((b) => b.y));
	const right = Math.max(...boxes.map((b) => b.x + b.width));
	const bottom = Math.max(...boxes.map((b) => b.y + b.height));
	return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Narrows a text wider than its room, its width guessed at `perChar`: sizes
 * may be estimates (the server, the zip).
 */
export const fit = (text: string, perChar: number, room: number) =>
	text.length * perChar > room ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : '';

/** Text as SVG content: names and labels are user text. */
export function escape(text: string): string {
	return (
		text
			// XML 1.0 forbids control characters other than tab, line feed and carriage return,
			// and these two: a strict reader refuses the whole image.
			// eslint-disable-next-line no-control-regex
			.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
	);
}
