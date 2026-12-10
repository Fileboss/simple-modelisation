import { useInternalNode } from '@xyflow/react';
import { borderPoint, boxOf, center } from '../canvas/geometry';

/** A straight line between two boxes, border to border. */
export function useStraightLine(source: string, target: string) {
	const sourceNode = useInternalNode(source);
	const targetNode = useInternalNode(target);
	if (!sourceNode || !targetNode) return null;
	const from = boxOf(sourceNode);
	const to = boxOf(targetNode);
	return { start: borderPoint(from, center(to)), end: borderPoint(to, center(from)) };
}
