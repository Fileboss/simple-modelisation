import type {
	ComponentNode,
	ConnectionEdge,
	DiagramEdge,
	DiagramNode
} from '@simple-modelisation/model/project.ts';
import { stepsText } from '@simple-modelisation/model/steps.ts';
import { strings } from '../ui/strings';

/** How much of a Note is read out as its name. */
const NOTE_START = 60;

/** What a screen reader calls a node: its type, then its name ("Service: Ticketing API"). */
export function nodeLabel(node: DiagramNode): string {
	const named = (type: string, name: unknown) => (name ? `${type}: ${String(name)}` : type);
	switch (node.type) {
		case 'component':
			return named(strings.types[(node as ComponentNode).componentType], node.name);
		case 'zone':
			return named(strings.system.zone, node.name);
		case 'entity':
			return named(strings.mcd.entity, node.name);
		case 'association':
			return named(strings.mcd.association, node.name);
		case 'view':
			return named(strings.view.title, node.name);
		case 'area':
			return named(strings.area.title, node.label);
		case 'note':
			return named(strings.note.title, String(node.text ?? '').slice(0, NOTE_START));
		case 'inheritance':
			return strings.mcd.inheritance;
		case 'cif':
			return strings.mcd.cif;
		default:
			return node.type;
	}
}

/** What a screen reader calls a link: what it is, its two ends, and what is written on it. */
export function edgeLabel(edge: DiagramEdge, nameOf: (id: string) => string): string {
	const [source, target] = [nameOf(edge.source), nameOf(edge.target)];
	switch (edge.type) {
		case 'connection': {
			const { flow, label, steps } = edge as ConnectionEdge;
			const stepped = steps && strings.steps.read(stepsText(steps), steps.length);
			const written = [stepped, flow && strings.flow.names[flow], label].filter(Boolean);
			return [strings.links.connection(source, target), ...written].join(', ');
		}
		case 'leg':
			// Its Cardinality has a button of its own, which says it as the Notation writes it.
			return strings.links.leg(source, target);
		case 'reads':
			return strings.links.reads(source, target);
		case 'isa':
			return strings.links.isa(target);
		default:
			return `${source} – ${target}`;
	}
}
