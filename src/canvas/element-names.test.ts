import { describe, expect, it } from 'vitest';
import { ProjectDocument } from '@simple-modelisation/model/project.ts';
import { edgeLabel, nodeLabel } from './element-names';

const namesOf = (project: ProjectDocument, diagram: string) => {
	const nodes = project.nodes(diagram);
	const nameOf = (id: string) => String(nodes.find((n) => n.id === id)?.name ?? '');
	return {
		nodes: nodes.map(nodeLabel),
		edges: project.edges(diagram).map((e) => edgeLabel(e, nameOf))
	};
};

describe('element names', () => {
	it('says the type and name of a System design element, and both ends of a Connection', () => {
		const project = new ProjectDocument();
		const diagram = project.addDiagram('system');
		const browser = project.addComponent(diagram, 'client', 'Browser', 0, 0);
		const api = project.addComponent(diagram, 'service', 'API', 300, 0);
		const link = project.addConnection(diagram, browser, api)!;
		project.setEdgeLabel(diagram, link, 'HTTPS');
		project.setConnectionFlow(diagram, link, 'read');
		project.addNote(diagram, 0, 200);
		const { nodes, edges } = namesOf(project, diagram);
		expect(nodes).toEqual(expect.arrayContaining(['Client: Browser', 'Service: API', 'Note']));
		expect(edges).toEqual(['Connection from Browser to API, Read, HTTPS']);
	});

	it('says both ends of a Leg and what a View reads', () => {
		const project = new ProjectDocument();
		const diagram = project.addDiagram('mcd');
		const order = project.addEntity(diagram, 0, 0, 'Order');
		const line = project.addEntity(diagram, 300, 0, 'Line');
		project.addAssociation(diagram, order, line);
		const view = project.addView(diagram, 0, 300, 'sales');
		project.addRead(diagram, view, order);
		const { nodes, edges } = namesOf(project, diagram);
		expect(nodes).toEqual(expect.arrayContaining(['Entity: Order', 'View: sales']));
		expect(edges.filter((e) => e.startsWith('Leg from'))).toHaveLength(2);
		expect(edges.join()).toMatch(/Leg from .* to Order/);
		expect(edges).toContain('sales reads Order');
	});
});
