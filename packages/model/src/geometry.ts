import { anchorPoint, anchorSide, type Anchor, type Anchors } from './anchors.ts';
import type { Point } from './project.ts';
import { orthogonalRoute, type End } from './routing.ts';

export type { Point };

/** A side of a box. */
export type Side = 'top' | 'right' | 'bottom' | 'left';

/**
 * Route geometry shared by the canvas and the SVG renderer: boxes, the sides
 * they face, the routes drawn between them.
 */

/** A box as drawn: top-left corner and size. */
export type Box = { x: number; y: number; width: number; height: number };

export function center(box: Box): Point {
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Where the line from a box's center toward `toward` leaves the box. */
export function borderPoint(box: Box, toward: Point): Point {
	const c = center(box);
	const dx = toward.x - c.x;
	const dy = toward.y - c.y;
	if (dx === 0 && dy === 0) return c;
	const scale = Math.min(
		dx === 0 ? Infinity : box.width / 2 / Math.abs(dx),
		dy === 0 ? Infinity : box.height / 2 / Math.abs(dy)
	);
	return { x: c.x + dx * scale, y: c.y + dy * scale };
}

/** An SVG path through `points` with rounded corners, as a routed Connection or Leg is drawn. */
export function routedPath(points: Point[], radius = 10): string {
	if (points.length < 3) return points.map((p, i) => `${i ? 'L' : 'M'} ${p.x},${p.y}`).join(' ');
	let path = `M ${points[0].x},${points[0].y}`;
	for (let i = 1; i < points.length - 1; i++) {
		const [before, corner, after] = [points[i - 1], points[i], points[i + 1]];
		const r = Math.min(radius, distance(before, corner) / 2, distance(corner, after) / 2);
		const enter = toward(corner, before, r);
		const leave = toward(corner, after, r);
		path += ` L ${enter.x},${enter.y} Q ${corner.x},${corner.y} ${leave.x},${leave.y}`;
	}
	const last = points[points.length - 1];
	return `${path} L ${last.x},${last.y}`;
}

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** A route's length, its corners taken as sharp. */
export const routeLength = (points: Point[]) =>
	points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);

function toward(from: Point, to: Point, length: number): Point {
	const d = distance(from, to) || 1;
	return { x: from.x + ((to.x - from.x) / d) * length, y: from.y + ((to.y - from.y) / d) * length };
}

/** The least room between two sides for a line and its arrowhead to show. */
const MIN_GAP = 24;
/** A step smaller than this reads as a mistake: the line goes straight. */
const MIN_STEP = 8;

/**
 * The sides two boxes face each other by: left/right when they sit side by side,
 * else top/bottom; the other pair when these leave no room between them, as when
 * one box starts under the end of the other.
 */
export function facingSides(source: Box, target: Box) {
	const a = center(source);
	const b = center(target);
	const between = (from: number, length: number, to: number, size: number) =>
		Math.max(from, to) - Math.min(from + length, to + size);
	const gapX = between(source.x, source.width, target.x, target.width);
	const gapY = between(source.y, source.height, target.y, target.height);
	const level = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
	const sideways = level ? gapX >= MIN_GAP || gapX >= gapY : gapY < MIN_GAP && gapX > gapY;
	const side = (box: Box, position: Side): Point => {
		if (position === 'left') return { x: box.x, y: box.y + box.height / 2 };
		if (position === 'right') return { x: box.x + box.width, y: box.y + box.height / 2 };
		if (position === 'top') return { x: box.x + box.width / 2, y: box.y };
		return { x: box.x + box.width / 2, y: box.y + box.height };
	};
	const sourcePosition: Side = sideways
		? b.x >= a.x
			? 'right'
			: 'left'
		: b.y >= a.y
			? 'bottom'
			: 'top';
	const opposite: Record<Side, Side> = {
		right: 'left',
		left: 'right',
		bottom: 'top',
		top: 'bottom'
	};
	const targetPosition = opposite[sourcePosition];
	return {
		start: side(source, sourcePosition),
		end: side(target, targetPosition),
		sourcePosition,
		targetPosition
	};
}

/** The right-angle route drawn between two boxes without stored bends: a step halfway, or straight when they are level. */
export function defaultRoute(source: Box, target: Box): Point[] {
	const { start, end, sourcePosition } = facingSides(source, target);
	if (sourcePosition === 'left' || sourcePosition === 'right') {
		if (Math.abs(start.y - end.y) < MIN_STEP) {
			const y = (start.y + end.y) / 2;
			return [
				{ x: start.x, y },
				{ x: end.x, y }
			];
		}
		const middle = (start.x + end.x) / 2;
		return [start, { x: middle, y: start.y }, { x: middle, y: end.y }, end];
	}
	if (Math.abs(start.x - end.x) < MIN_STEP) {
		const x = (start.x + end.x) / 2;
		return [
			{ x, y: start.y },
			{ x, y: end.y }
		];
	}
	const middle = (start.y + end.y) / 2;
	return [start, { x: start.x, y: middle }, { x: end.x, y: middle }, end];
}

/**
 * How a route leaves or enters a box toward its first or last bend, keeping
 * right angles: straight from the side the bend is level with; when the bend is
 * just off the drawn box (the layout reserved a larger one), from the nearest
 * point of that side with an elbow; otherwise where the line toward the bend
 * leaves the box. Returns the points from the box to just before the bend.
 */
export function attachRoute(box: Box, bend: Point): Point[] {
	const c = center(box);
	const clamp = (value: number, low: number, high: number) =>
		Math.min(Math.max(value, low + 4), high - 4);
	if (bend.x >= box.x + box.width || bend.x <= box.x) {
		const side = bend.x >= c.x ? box.x + box.width : box.x;
		if (bend.y >= box.y && bend.y <= box.y + box.height) return [{ x: side, y: bend.y }];
		const level = clamp(bend.y, box.y, box.y + box.height);
		return [
			{ x: side, y: level },
			{ x: bend.x, y: level }
		];
	}
	if (bend.y >= box.y + box.height || bend.y <= box.y) {
		const side = bend.y >= c.y ? box.y + box.height : box.y;
		return [{ x: bend.x, y: side }];
	}
	return [borderPoint(box, bend)];
}

/** A whole drawn route: from the source box, through the bends, into the target box. */
export function drawnRoute(source: Box, bends: Point[], target: Box): Point[] {
	return [
		...attachRoute(source, bends[0]),
		...bends,
		...attachRoute(target, bends.at(-1)!).reverse()
	];
}

/**
 * A Connection's drawn route: around its boxes from and to its Anchors when it
 * has any, else through its stored bends, else a right-angle step.
 */
export function connectionRoute(
	source: Box,
	target: Box,
	bends?: Point[],
	anchors: Anchors = {}
): Point[] {
	if (anchors.source || anchors.target) {
		const facing = facingSides(source, target);
		return orthogonalRoute(
			endOf(source, anchors.source) ?? {
				at: facing.start,
				side: facing.sourcePosition,
				box: source
			},
			endOf(target, anchors.target) ?? { at: facing.end, side: facing.targetPosition, box: target }
		);
	}
	return bends?.length ? drawnRoute(source, bends, target) : defaultRoute(source, target);
}

const endOf = (box: Box, anchor?: Anchor): End | undefined =>
	anchor && { at: anchorPoint(box, anchor), side: anchorSide(anchor), box };

/** The middle of a route's longest segment: away from bends, where labels collide least. */
export function labelPoint(points: Point[]): Point {
	let best = 0;
	for (let i = 1; i < points.length - 1; i++) {
		if (distance(points[i], points[i + 1]) > distance(points[best], points[best + 1])) best = i;
	}
	return {
		x: (points[best].x + points[best + 1].x) / 2,
		y: (points[best].y + points[best + 1].y) / 2
	};
}

/** The point a fraction `t` of the way along a route, from its start (0) to its end (1). */
export function pointAlong(points: Point[], t: number): Point {
	const lengths = points.slice(1).map((p, i) => distance(points[i], p));
	const total = lengths.reduce((sum, length) => sum + length, 0);
	let left = Math.min(1, Math.max(0, t)) * total;
	for (let i = 0; i < lengths.length; i++) {
		if (left <= lengths[i] && lengths[i] > 0) return toward(points[i], points[i + 1], left);
		left -= lengths[i];
	}
	return points[points.length - 1];
}

/** How far along a route, from 0 to 1, its nearest point to `at` is. */
export function nearestAlong(points: Point[], at: Point): number {
	let walked = 0;
	let best = { distance: Infinity, walked: 0 };
	for (let i = 1; i < points.length; i++) {
		const [a, b] = [points[i - 1], points[i]];
		const length = distance(a, b);
		const along =
			length === 0 ? 0 : ((at.x - a.x) * (b.x - a.x) + (at.y - a.y) * (b.y - a.y)) / length;
		const step = Math.min(length, Math.max(0, along));
		const gap = distance(at, toward(a, b, step));
		if (gap < best.distance) best = { distance: gap, walked: walked + step };
		walked += length;
	}
	return walked === 0 ? 0 : best.walked / walked;
}
