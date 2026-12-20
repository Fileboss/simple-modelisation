import { describe, expect, it } from 'vitest';
import { ENGLISH_NAMES } from '../names.ts';
import type { MeasureText } from '../label-placement.ts';
import { ProjectDocument, type DiagramKind } from '../project.ts';
import { mcdSvg } from './mcd.ts';
import { systemSvg } from './system.ts';

const CIF = 'One stage and one time slot give one artist: the CIF keeps it out of the key.';
const TEXTS = [
	CIF,
	'',
	'a\n\n\nb\n\nc\n\n',
	'x'.repeat(200),
	`see https://example.org/${'path/'.repeat(30)} for more`,
	'WWW MMM '.repeat(12),
	'a well-known, up-to-date, state-of-the-art, end-to-end set-up',
	'日本語のとても長いメモ'.repeat(6)
];

type Measured = (width: number) => { width: number; height: number };

/** The image of a lone Note of `width`, alone so that it makes the frame. */
function image(kind: DiagramKind, text: string, width: number, options: Options) {
	const project = new ProjectDocument();
	const d = project.addDiagram(kind);
	project.setNoteWidth(d, project.addNote(d, 40, 60, text), 40, width);
	const { measured, measureNote } = options;
	const size = measured?.(width);
	return kind === 'mcd'
		? mcdSvg(project.nodes(d), [], {
				notation: 'merise',
				names: ENGLISH_NAMES,
				measured: () => size,
				measureNote
			})
		: systemSvg(project.nodes(d), [], {
				names: ENGLISH_NAMES,
				...(size && { sizeOf: () => size }),
				measureNote
			});
}
type Options = { measured?: Measured; measureNote?: MeasureText };

const numbers = (svg: string, pattern: RegExp) =>
	[...svg.matchAll(pattern)].map((m) => m.slice(1).map(Number));

describe.each(['mcd', 'system'] as const)('a Note in the image of a Diagram (%s)', (kind) => {
	// As the canvas may measure one: a height that is not the one of the image's lines.
	const short: Measured = (width) => ({ width, height: 80 });
	it.each([
		['at the estimated size', {}],
		['at the size the canvas measured', { measured: short }],
		['with the page measuring its text', { measured: short, measureNote: (t) => t.length * 9 }]
	] as [string, Options][])('holds its text, and the frame holds it, %s', (_, options) => {
		for (const text of TEXTS) {
			for (const width of [120, 170, 600]) {
				const svg = image(kind, text, width, options);
				const [[frameY, frameHeight]] = numbers(svg, /viewBox="\S+ (\S+) \S+ (\S+)"/g);
				const [[top, height]] = numbers(svg, /y="(\S+)" width="\S+" height="(\S+)" rx="4"/g);
				const lines = numbers(svg, /y="(\S+)" font-size="13.125"/g).map(([y]) => y);
				expect(Math.min(...lines) - 10).toBeGreaterThanOrEqual(top);
				expect(Math.max(...lines) + 10).toBeLessThanOrEqual(top + height);
				expect(frameY + frameHeight).toBeGreaterThanOrEqual(top + height);
			}
		}
	});

	it('wraps as the page measures its text, not by a guess', () => {
		const at = (measureNote: MeasureText) => image(kind, CIF, 170, { measureNote });
		// The widths the canvas font gives these lines (system-ui on a Mac), all within 144px.
		const svg = at((text) => text.length * 6.2);
		expect([...svg.matchAll(/font-size="13.125"[^>]*>([^<]*)</g)].map((m) => m[1])).toEqual([
			'One stage and one time',
			'slot give one artist:',
			'the CIF keeps it out of',
			'the key.'
		]);
		expect(svg).toContain('height="105"');
		expect(at((text) => text.length * 14)).not.toContain('>One stage and one time<');
	});
});
