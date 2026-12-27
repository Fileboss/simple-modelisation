// Canvas limits every browser accepts: Safari caps the area, Chrome and Firefox each side.
// The server keeps to them too: they bound the memory a PNG takes.
const MAX_SIDE = 16384;
const MAX_AREA = 16777216;

/** The PNG's scale: 2 for sharp text, less when a large Diagram would go past the limits. */
export function pngScale(frame: { width: number; height: number }): number {
	return Math.min(
		2,
		MAX_SIDE / Math.max(frame.width, frame.height),
		Math.sqrt(MAX_AREA / (frame.width * frame.height))
	);
}
