import type { Box, Point } from './geometry';

/** The gap kept around a new element. */
const GAP = 24;
/** How many places away from the centre are tried: past them, the centre will do. */
const RINGS = 12;

const overlaps = (a: Box, b: Box) =>
	a.x < b.x + b.width + GAP &&
	b.x < a.x + a.width + GAP &&
	a.y < b.y + b.height + GAP &&
	b.y < a.y + a.height + GAP;

/** Where a new element of `size` goes: centred on `centre`, or the closest place clear of `taken`. */
export function freePlace(
	centre: Point,
	size: { width: number; height: number },
	taken: Box[]
): Box {
	const at = (column: number, row: number): Box => ({
		...size,
		x: centre.x - size.width / 2 + (column * (size.width + GAP)) / 2,
		y: centre.y - size.height / 2 + (row * (size.height + GAP)) / 2
	});
	const places: { box: Box; away: number }[] = [];
	for (let column = -RINGS; column <= RINGS; column++) {
		for (let row = -RINGS; row <= RINGS; row++) {
			const box = at(column, row);
			const away = Math.hypot(
				box.x + size.width / 2 - centre.x,
				box.y + size.height / 2 - centre.y
			);
			places.push({ box, away });
		}
	}
	places.sort((a, b) => a.away - b.away);
	return places.find(({ box }) => !taken.some((other) => overlaps(box, other)))?.box ?? at(0, 0);
}
