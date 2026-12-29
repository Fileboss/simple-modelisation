import { takesRuntime } from '@simple-modelisation/model/component-types.ts';
import type {
	CifNode,
	AreaNode,
	InheritanceNode,
	IsaEdge,
	AssociationNode,
	ComponentNode,
	ConnectionEdge,
	Diagram,
	DiagramEdge,
	DiagramNode,
	EntityNode,
	LegEdge,
	NoteNode,
	ProjectDocument,
	ViewNode,
	ZoneNode
} from '@simple-modelisation/model/project.ts';
import { viewColumns } from '@simple-modelisation/model/sql/views.ts';
import { estimatedSize } from '@simple-modelisation/model/layout.ts';
import { effectiveProviders, zoneParents } from '@simple-modelisation/model/zones.ts';
import { ENGLISH_NAMES } from '@simple-modelisation/model/names.ts';
import { deriveMld } from '@simple-modelisation/model/sql/mld.ts';
import { systemSvg } from '@simple-modelisation/model/svg/system.ts';
import { mcdSvg } from '@simple-modelisation/model/svg/mcd.ts';
import type { Notation } from '@simple-modelisation/model/mcd-drawing.ts';
import { mldText, postgresScript } from '@simple-modelisation/model/sql/postgres.ts';
import type { Attribute } from '@simple-modelisation/model/project.ts';
import { dataTypeText } from './mcp-data-types.ts';
import { ToolError } from './mcp-error.ts';

/** The most elements an error lists. */
const MAX_KNOWN = 8;

/** Names are compared up to here: what an agent sends as a name has no bound of its own. */
const MAX_COMPARED = 100;

/** How far `name` is from `asked`, from 0 (the same) to 1 (nothing alike). */
function distance(name: string, asked: string): number {
	const [a, b] = [name, asked].map((text) => text.slice(0, MAX_COMPARED).toLowerCase());
	// Levenshtein, one row at a time.
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const next = [i];
		for (let j = 1; j <= b.length; j++) {
			next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		row = next;
	}
	const longest = Math.max(a.length, b.length, 1);
	const edits = row[b.length] / longest;
	// A part of a name is close to it, the more so the more of it there is.
	const isPart = a.includes(b) || b.includes(a);
	return isPart ? edits / 2 : edits;
}

/**
 * What an error lists of what exists: all of a few elements, else those whose
 * name is closest to `asked`, so that one typo on a big Diagram stays short.
 */
export function known(items: { name: string; text: string }[], asked: string): string {
	if (items.length === 0) return 'Known: none.';
	if (items.length <= MAX_KNOWN) return `Known: ${items.map((i) => i.text).join(', ')}.`;
	const closest = items
		.map((item) => ({ item, far: distance(item.name, asked) }))
		.sort((a, b) => a.far - b.far)
		.slice(0, MAX_KNOWN)
		.map(({ item }) => item.text);
	return `Known, the closest first: ${closest.join(', ')} and ${items.length - MAX_KNOWN} more.`;
}

/** The one item `reference` names, by id or exact name; an error lists the candidates otherwise. */
export function pick<T extends { id: string; name?: unknown }>(
	items: T[],
	reference: string,
	what: string
): T {
	const byId = items.find((item) => item.id === reference);
	if (byId) return byId;
	const named = items.filter((item) => item.name === reference);
	if (named.length === 1) return named[0];
	if (named.length > 1) {
		const ids = named.slice(0, MAX_KNOWN).map((n) => n.id);
		const more = named.length > MAX_KNOWN ? ` and ${named.length - MAX_KNOWN} more` : '';
		throw new ToolError(
			`Several ${what}s are named "${reference}": ${ids.join(', ')}${more}. Use an id.`
		);
	}
	// A Note has no name: its type says what it is.
	const candidates = items.map((item) => {
		const name = String(item.name ?? (item as { type?: string }).type);
		return { name, text: `${name} (${item.id})` };
	});
	throw new ToolError(`No ${what} "${reference}". ${known(candidates, reference)}`);
}

export function pickDiagram(project: ProjectDocument, reference: string, kind?: Diagram['kind']) {
	const diagram = pick(project.diagrams(), reference, 'diagram');
	if (kind && diagram.kind !== kind) {
		throw new ToolError(
			`"${diagram.name}" is not ${kind === 'mcd' ? 'an MCD' : 'a System design diagram'}.`
		);
	}
	return diagram;
}

export function describeProject(project: ProjectDocument) {
	return {
		name: project.name(),
		diagrams: project.diagrams().map((d) => ({ id: d.id, name: d.name, kind: d.kind }))
	};
}

/** An element without its fields that are null, false or empty, which the tool's description says. */
const lean = <T extends object>(element: T) =>
	Object.fromEntries(
		Object.entries(element).filter(
			([, value]) =>
				value !== undefined &&
				value !== null &&
				value !== false &&
				value !== '' &&
				!(Array.isArray(value) && value.length === 0)
		)
	) as Partial<T>;

/** Attributes as agents write them: their Data type as text. */
const attributesOf = (attributes: Attribute[]) =>
	attributes.map((a) => lean({ ...a, type: dataTypeText(a.type) }));

export function describeDiagram(project: ProjectDocument, reference: string) {
	const diagram = pickDiagram(project, reference);
	const nodes = project.nodes(diagram.id);
	const edges = project.edges(diagram.id);
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const nameOf = (id: string) => String(byId.get(id)?.name ?? id);
	const sharing = new Map<unknown, number>();
	for (const { name } of nodes) sharing.set(name, (sharing.get(name) ?? 0) + 1);
	/** What names an element in the tools: its name, or its id when others share the name. */
	const refOf = (id: string) => (sharing.get(byId.get(id)?.name) === 1 ? nameOf(id) : id);
	const base = { id: diagram.id, name: diagram.name, kind: diagram.kind };
	// Where each element is drawn, at the model's estimated size: what move_elements adjusts.
	const box = (n: DiagramNode) => ({ x: n.x, y: n.y, ...estimatedSize(n) });
	/** The Notes, with the Zone each lies in on a System design diagram. */
	const notesOf = (zoneOf?: (id: string) => { id: string; name: string } | null) =>
		only<NoteNode>(nodes, 'note').map((n) =>
			lean({
				id: n.id,
				text: n.text,
				color: n.color ?? 'yellow',
				...box(n),
				...(zoneOf && { zone: zoneOf(n.id) })
			})
		);

	if (diagram.kind === 'system') {
		// The innermost Zone each element lies in, as drawn.
		const parents = zoneParents(nodes, estimatedSize);
		// A Component's Provider as shown: its own, else its Zone's (provider_from names that Zone).
		const providers = effectiveProviders(nodes, parents);
		const providerOf = (id: string) => {
			const effective = providers.get(id);
			return {
				provider: effective?.provider ?? null,
				provider_from: effective?.from ? { id: effective.from, name: nameOf(effective.from) } : null
			};
		};
		// By id and name: Zone names need not be unique (a Private subnet per region).
		const zoneOf = (id: string) => {
			const parent = parents.get(id);
			return parent ? { id: parent, name: nameOf(parent) } : null;
		};
		return {
			...base,
			zones: only<ZoneNode>(nodes, 'zone').map((z) =>
				lean({
					id: z.id,
					name: z.name,
					zone: zoneOf(z.id),
					x: z.x,
					y: z.y,
					width: z.width,
					height: z.height,
					provider: z.provider ?? null
				})
			),
			components: only<ComponentNode>(nodes, 'component').map((c) =>
				lean({
					id: c.id,
					name: c.name,
					type: c.componentType,
					skin: c.skin,
					hosting: c.hosting ?? null,
					...providerOf(c.id),
					...(c.componentType === 'disk' && { disk_kind: c.diskKind ?? null }),
					...(c.componentType === 'job' && { job_kind: c.jobKind ?? null }),
					...(takesRuntime(c.componentType) && { runtime: c.runtime ?? null }),
					zone: zoneOf(c.id),
					...box(c)
				})
			),
			notes: notesOf(zoneOf),
			connections: only<ConnectionEdge>(edges, 'connection').map((c) =>
				lean({
					id: c.id,
					from: refOf(c.source),
					to: refOf(c.target),
					label: c.label,
					flow: c.flow ?? null,
					async: c.async === true,
					steps: c.steps ?? null,
					label_position: c.labelPosition ?? null,
					from_anchor: c.sourceAnchor ?? null,
					to_anchor: c.targetAnchor ?? null
				})
			)
		};
	}

	const legs = only<LegEdge>(edges, 'leg');
	return {
		...base,
		notes: notesOf(),
		areas: only<AreaNode>(nodes, 'area').map((a) =>
			lean({
				id: a.id,
				label: a.label,
				color: a.color ?? 'blue',
				...box(a)
			})
		),
		entities: only<EntityNode>(nodes, 'entity').map((e) =>
			lean({
				id: e.id,
				name: e.name,
				attributes: attributesOf(e.attributes),
				comment: e.comment ?? null,
				// By id and name: Attribute names need not be unique.
				unique_groups: (e.uniques ?? []).map((group) =>
					group.map((id) => ({ id, name: e.attributes.find((a) => a.id === id)!.name }))
				),
				...box(e)
			})
		),
		associations: only<AssociationNode>(nodes, 'association').map((a) =>
			lean({
				id: a.id,
				name: a.name,
				attributes: attributesOf(a.attributes),
				comment: a.comment ?? null,
				legs: legs
					.filter((l) => l.source === a.id)
					.map((l) =>
						lean({
							id: l.id,
							entity: refOf(l.target),
							cardinality: l.cardinality,
							relative: l.relative === true,
							foreign_key: l.fkName ?? null
						})
					),
				...box(a)
			})
		),
		inheritances: only<InheritanceNode>(nodes, 'inheritance').map((i) =>
			lean({
				id: i.id,
				parent: refOf(i.parent),
				children: edges
					.filter((e) => e.type === 'isa' && e.source === i.id)
					.map((e) => refOf(e.target)),
				// The names given to the foreign keys of its children.
				foreign_keys: only<IsaEdge>(edges, 'isa')
					.filter((e) => e.source === i.id && e.fkName)
					.map((e) => ({ child: { id: e.target, name: nameOf(e.target) }, name: e.fkName })),
				constraint: i.constraint ?? 'none',
				translation: i.translation ?? 'reference',
				...box(i)
			})
		),
		views: only<ViewNode>(nodes, 'view').map((v) =>
			lean({
				id: v.id,
				name: v.name,
				sql: v.sql,
				materialized: v.materialized === true,
				comment: v.comment ?? null,
				// As far as a scan can tell: `?` where it cannot name one.
				columns: viewColumns(v.sql),
				reads: edges
					.filter((e) => e.type === 'reads' && e.source === v.id)
					.map((e) => ({ id: e.target, name: nameOf(e.target) })),
				...box(v)
			})
		),
		cifs: only<CifNode>(nodes, 'cif').map((c) => {
			const legOf = (id: string) => ({
				leg: id,
				entity: refOf(legs.find((l) => l.id === id)?.target ?? id)
			});
			return {
				id: c.id,
				association: refOf(c.association),
				determinants: c.determinants.map(legOf),
				determined: legOf(c.determined),
				...box(c)
			};
		})
	};
}

export function mcdSql(project: ProjectDocument, reference: string) {
	const diagram = pickDiagram(project, reference, 'mcd');
	const mld = deriveMld(project.nodes(diagram.id), project.edges(diagram.id));
	return { mld: mldText(mld), sql: postgresScript(mld, diagram.name), warnings: mld.warnings };
}

function only<T extends DiagramNode | DiagramEdge>(
	items: (DiagramNode | DiagramEdge)[],
	type: string
) {
	return items.filter((item) => item.type === type) as T[];
}

/**
 * Each Diagram drawn as SVG: the one named, else every Diagram of the Project;
 * those with nothing in them come back in `empty`. Legends on System design
 * diagrams, MCDs in the given Notation, with their types when asked for.
 */
export function exportDiagrams(
	project: ProjectDocument,
	reference?: string,
	{
		legend = true,
		notation = 'merise',
		types = false
	}: { legend?: boolean; notation?: Notation; types?: boolean } = {}
) {
	const diagrams = reference ? [pickDiagram(project, reference)] : project.diagrams();
	const drawn = diagrams
		.map((d) => ({ d, nodes: project.nodes(d.id) }))
		.filter(({ nodes }) => nodes.length > 0);
	return {
		images: drawn.map(({ d, nodes }) => {
			const edges = project.edges(d.id);
			return {
				id: d.id,
				name: d.name,
				svg:
					d.kind === 'mcd'
						? mcdSvg(nodes, edges, { notation, types, names: ENGLISH_NAMES })
						: systemSvg(nodes, edges, { names: ENGLISH_NAMES, legend })
			};
		}),
		empty: diagrams.filter((d) => !drawn.some((x) => x.d === d)).map((d) => d.name)
	};
}
