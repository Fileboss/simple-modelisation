import { Handle, Position, type NodeProps } from '@xyflow/react';
import { useCanvas } from '../canvas/canvas-context';
import { EditableText } from '../canvas/EditableText';
import { shownType } from '@simple-modelisation/model/mcd-drawing.ts';
import type {
	AssociationNode as AssociationData,
	Attribute,
	EntityNode as EntityData
} from '@simple-modelisation/model/project.ts';
import {
	umlAttribute,
	useNotation,
	useTypesShown,
	type AssociationClassSide,
	type NaryAssociation
} from './notation';
import type { UmlConstraints } from './cif';

const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];

/**
 * An Entity: in Merise, Looping's style (orange header, yellow body, Identifier
 * underlined); in UML, a class listing `name : Type`.
 */
export function EntityNode({ id, data, selected }: NodeProps) {
	const { project, diagramId } = useCanvas();
	const entity = data as EntityData;
	const isUml = useNotation(diagramId) === 'uml';
	return (
		<div
			className={`${isUml ? 'uml-class' : 'entity'} ${selected ? 'selected' : ''}`}
			translate="no"
		>
			<EditableText
				name="entity-name"
				className="entity-name"
				value={entity.name}
				onChange={(name) => project.renameNode(diagramId, id, name)}
			/>
			<AttributeList nodeId={id} attributes={entity.attributes} isUml={isUml} />
			{SIDES.map((side) => (
				<Handle key={side} id={side} type="source" position={side} className="handle" />
			))}
		</div>
	);
}

/**
 * An Association: in Merise, Looping's cyan rounded box with its name above its
 * Attributes; in UML, its name on the line between its classes (a diamond with
 * its name under it when N-ary), with its Attributes in an association class
 * joined by a dashed line.
 */
export function AssociationNode({ id, data, selected }: NodeProps) {
	const { project, diagramId } = useCanvas();
	const association = data as AssociationData;
	const isUml = useNotation(diagramId) === 'uml';
	if (isUml && (data as NaryAssociation).umlNary) {
		// The node is the diamond alone: Legs end on its box; name and class hang outside it.
		return (
			<div className={`uml-nary ${selected ? 'selected' : ''}`} translate="no">
				<svg className="uml-diamond" viewBox="0 0 44 44" aria-hidden="true">
					<path d="M22 2 L42 22 L22 42 L2 22 Z" />
				</svg>
				<EditableText
					name="association-name"
					className="uml-nary-name"
					value={association.name}
					onChange={(name) => project.renameNode(diagramId, id, name)}
				/>
				{(data as UmlConstraints).umlConstraints && (
					<div className="uml-constraints">
						{(data as UmlConstraints).umlConstraints!.map(({ id: cif, text }) => (
							<span key={cif}>{text}</span>
						))}
					</div>
				)}
				{association.attributes.length > 0 && (
					<div
						className={`uml-association-class uml-side-${(data as AssociationClassSide).umlSide ?? 'top'}`}
					>
						<AttributeList nodeId={id} attributes={association.attributes} isUml />
					</div>
				)}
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
	if (isUml) {
		return (
			<div className={`uml-association ${selected ? 'selected' : ''}`} translate="no">
				<EditableText
					name="association-name"
					className="uml-association-name"
					value={association.name}
					onChange={(name) => project.renameNode(diagramId, id, name)}
				/>
				{association.attributes.length > 0 && (
					<div
						className={`uml-association-class uml-side-${(data as AssociationClassSide).umlSide ?? 'top'}`}
					>
						<AttributeList nodeId={id} attributes={association.attributes} isUml />
					</div>
				)}
				<Handle
					type="source"
					position={Position.Top}
					isConnectable={false}
					className="hidden-handle"
				/>
				{/* Dragged to a class, they add a Leg. */}
				{SIDES.map((side) => (
					<Handle key={side} id={side} type="source" position={side} className="handle" />
				))}
			</div>
		);
	}
	return (
		<div className={`association ${selected ? 'selected' : ''}`} translate="no">
			<EditableText
				name="association-name"
				className="association-name"
				value={association.name}
				onChange={(name) => project.renameNode(diagramId, id, name)}
			/>
			<AttributeList nodeId={id} attributes={association.attributes} isUml={false} />
			{/* React Flow draws an edge only between handles: the first, hidden, anchors the stored Legs. */}
			<Handle
				type="source"
				position={Position.Top}
				isConnectable={false}
				className="hidden-handle"
			/>
			{/* Dragged to an Entity, they add a Leg. */}
			{SIDES.map((side) => (
				<Handle key={side} id={side} type="source" position={side} className="handle" />
			))}
		</div>
	);
}

type AttributeListProps = { nodeId: string; attributes: Attribute[]; isUml: boolean };

function AttributeList({ nodeId, attributes, isUml }: AttributeListProps) {
	const { project, diagramId } = useCanvas();
	const typed = useTypesShown(diagramId) && !isUml;
	return (
		<div className="attributes">
			{attributes.map((attribute) => (
				<EditableText
					name="attribute-name"
					key={attribute.id}
					className={`attribute ${!isUml && attribute.identifier ? 'identifier' : ''} ${typed ? 'typed' : ''}`}
					value={attribute.name}
					// A line that also shows the type still edits the name on a double-click.
					display={
						isUml ? (
							umlAttribute(attribute)
						) : typed ? (
							<>
								<span className="attribute-name">{attribute.name}</span>{' '}
								<span className="attribute-type">{shownType(attribute)}</span>
							</>
						) : undefined
					}
					onChange={(name) => project.renameAttribute(diagramId, nodeId, attribute.id, name)}
				/>
			))}
		</div>
	);
}
