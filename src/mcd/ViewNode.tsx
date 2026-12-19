import {
	BaseEdge,
	Handle,
	Position,
	useInternalNode,
	type EdgeProps,
	type NodeProps
} from '@xyflow/react';
import { useCanvas } from '../canvas/canvas-context';
import { EditableText } from '../canvas/EditableText';
import type { RemoteHighlight } from '../canvas/DiagramCanvas';
import { readsPath } from '@simple-modelisation/model/mcd-drawing.ts';
import type {
	ReadsEdge as ReadsData,
	ViewNode as ViewData
} from '@simple-modelisation/model/project.ts';
import { boxOf } from '../canvas/geometry';
import { useViewColumns } from './view-columns';
import { useNotation } from './notation';

const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];

/**
 * A View: in Merise, a violet box with a dashed border and a VIEW tag on its
 * top edge; in UML, a class marked «view». Its columns in italics, untyped, a
 * `?` for one the scan cannot name. Dragged from a dot to what it reads, it
 * links them.
 */
export function ViewNode({ id, data, selected }: NodeProps) {
	const { project, diagramId } = useCanvas();
	const view = data as ViewData;
	const isUml = useNotation(diagramId) === 'uml';
	const columns = useViewColumns(view.sql);
	const materialized = view.materialized === true;
	return (
		<div className={`${isUml ? 'uml-class uml-view' : 'view'} ${selected ? 'selected' : ''}`}>
			{isUml ? (
				<span className="view-stereotype">{materialized ? '«materialized view»' : '«view»'}</span>
			) : (
				<span className="view-tag">{materialized ? 'MATERIALIZED VIEW' : 'VIEW'}</span>
			)}
			<EditableText
				className="entity-name view-name"
				name="view-name"
				value={view.name}
				onChange={(name) => project.renameNode(diagramId, id, name)}
			/>
			<div className="attributes view-columns">
				{columns.map((column, index) => (
					<span key={index} className={`attribute ${column === '?' ? 'view-unknown' : ''}`}>
						{column}
					</span>
				))}
			</div>
			{/* React Flow draws an edge only between handles: the first, hidden, anchors the stored links. */}
			<Handle
				type="source"
				position={Position.Top}
				isConnectable={false}
				className="hidden-handle"
			/>
			{SIDES.map((side) => (
				<Handle key={side} id={side} type="source" position={side} className="handle" />
			))}
		</div>
	);
}

/**
 * A View's link to what it reads: dashed, violet, an open arrow on what is
 * read, along a Tidy up's route if it has one.
 */
export function ReadsEdge({ id, source, target, selected, data }: EdgeProps) {
	const { diagramId } = useCanvas();
	// Straight in UML, as Legs are: a route was laid out for Merise's boxes.
	const isUml = useNotation(diagramId) === 'uml';
	const sourceNode = useInternalNode(source);
	const targetNode = useInternalNode(target);
	if (!sourceNode || !targetNode) return null;
	const read = data as (ReadsData & RemoteHighlight) | undefined;
	const { path } = readsPath(
		boxOf(sourceNode),
		boxOf(targetNode),
		isUml ? undefined : read?.points
	);
	const marker = `reads-${id}`;
	const stroke = selected ? 'var(--accent)' : (read?.remoteColor ?? '#5b4bb0');
	return (
		<>
			<defs>
				<marker
					id={marker}
					viewBox="0 0 10 10"
					refX="10"
					refY="5"
					markerWidth="9"
					markerHeight="9"
					markerUnits="userSpaceOnUse"
					orient="auto"
				>
					<path d="M 0,0 L 10,5 L 0,10" fill="none" stroke={stroke} strokeWidth="1.6" />
				</marker>
			</defs>
			<BaseEdge
				id={id}
				path={path}
				markerEnd={`url(#${marker})`}
				style={{ stroke, strokeWidth: 1.3, strokeDasharray: '5 4' }}
			/>
		</>
	);
}
