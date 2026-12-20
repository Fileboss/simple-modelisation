import type { MeasureText } from '@simple-modelisation/model/label-placement.ts';
import { NOTE_FONT_SIZE, roughNoteWidth } from '@simple-modelisation/model/layout.ts';

let context: CanvasRenderingContext2D | null | undefined;

/** Measures text in the page in `font` (a CSS font), or by `rough` where it cannot. */
export const measureIn =
	(font: string, rough: MeasureText): MeasureText =>
	(text) => {
		context ??= document.createElement('canvas').getContext('2d');
		if (!context) return rough(text);
		context.font = font;
		return context.measureText(text).width;
	};

/** A Note's text width in its font (.note): its images wrap as the screen does. */
export const measureNote = measureIn(
	`${NOTE_FONT_SIZE}px system-ui, "Segoe UI", Roboto, sans-serif`,
	roughNoteWidth
);
