import { ANCHORS } from '@simple-modelisation/model/anchors.ts';
import { areasInOrder, withoutAreas } from '@simple-modelisation/model/areas.ts';
import {
	takesHosting,
	takesProvider,
	takesRuntime,
	type ComponentType
} from '@simple-modelisation/model/component-types.ts';
import { SKIN_LOOKS } from '@simple-modelisation/model/looks.ts';
import {
	AREA_COLORS,
	AREA_MIN,
	CARDINALITIES,
	canBeRelative,
	COMPONENT_TYPE_IDS,
	DISK_KINDS,
	JOB_KINDS,
	FLOWS,
	HOSTINGS,
	INHERITANCE_CONSTRAINTS,
	INHERITANCE_TRANSLATIONS,
	MAX_AREA_LABEL,
	NOTE_COLORS,
	NOTE_WIDTHS,
	READABLE_TYPES,
	PROVIDERS,
	RUNTIMES,
	type Attribute,
	type DiskKind,
	type JobKind,
	type Hosting,
	type Provider,
	type Runtime,
	ZONE_DEFAULT,
	ZONE_PADDING,
	type DiagramNode,
	type Point,
	type ZoneNode,
	type LegEdge,
	type ProjectDocument
} from '@simple-modelisation/model/project.ts';
import {
	estimatedSize,
	elementOfNote,
	layoutDiagram,
	layoutFingerprint,
	noteSize
} from '@simple-modelisation/model/layout.ts';
import {
	checkProblem,
	cleanCheck,
	ENGLISH_PROBLEMS,
	isForeignKeyName,
	MAX_CHECK,
	MAX_COMMENT
} from '@simple-modelisation/model/sql/constraints.ts';
import {
	DATABASE_KINDS,
	SERVICE_FRAMEWORKS,
	SERVICE_SAAS,
	SKIN_IDS,
	skinFits,
	skinRuntimes,
	type SkinId
} from '@simple-modelisation/model/skins.ts';
import { MAX_STEP, MAX_STEPS, readSteps, shiftOthers } from '@simple-modelisation/model/steps.ts';
import {
	cleanViewSql,
	ENGLISH_VIEW_PROBLEMS,
	MAX_VIEW_SQL,
	viewSqlProblem
} from '@simple-modelisation/model/sql/views.ts';
import {
	inside,
	nodeBox,
	overlaps,
	zoneContent,
	zoneParents,
	type Box
} from '@simple-modelisation/model/zones.ts';
import { z } from 'zod';
import type { ProjectAccess, RegisterTool } from './mcp.ts';
import { projectArgument } from './mcp.ts';
import { DATA_TYPES_TEXT, parseDataType } from './mcp-data-types.ts';
import { ToolError } from './mcp-error.ts';
import { strict } from './mcp-schema.ts';
import { known, pick, pickDiagram } from './mcp-views.ts';

const diagramArgument = z.string().describe('Diagram id or exact name.');
const hostingArgument = z
	.enum(HOSTINGS)
	.describe(
		'Where the Component runs: bare-metal, vm (a VM or VPS we run), docker (containers on our servers), kubernetes, managed (a cloud service), serverless (functions), external (a third-party service). Not for a person, a client or a disk.'
	);
const providerArgument = z
	.enum(PROVIDERS)
	.describe(
		'Whose infrastructure the Component runs on, with any Hosting. Not for a person or a client.'
	);
const componentTypeArgument = z
	.enum(COMPONENT_TYPE_IDS)
	.describe(
		'person: someone who uses or runs the system (Skins: customer, admin, partner, support; no hosting or provider). client: what the end user runs it in (browser, phone; no hosting or provider). service: software that answers calls, a web app or an external service included. job: software that runs on a schedule or on work it is given (a cron, a batch, a queue worker). The others are software or storage.'
	);
const jobKindArgument = z
	.enum(JOB_KINDS)
	.describe(
		'What sets a job to work: cron (the clock), worker (messages on a queue, running all the time) or batch (a batch of work, then it stops).'
	);
const flowArgument = z
	.enum(FLOWS)
	.describe(
		'What the data does, seen from the Component the arrow starts at (who initiates): read (it comes back), write (it goes to the target), read-write.'
	);
const asyncArgument = z
	.boolean()
	.describe(
		'Whether the caller does not wait for an answer (an event, a message on a queue): drawn dashed. It goes with any Flow.'
	);
const stepsArgument = z
	.array(z.number().int().min(1).max(MAX_STEP))
	.max(MAX_STEPS)
	.describe(
		'When a journey through the system goes over this Connection: [1], or [1, 4] when it comes back; shown before its label. A Diagram has one journey; Connections with the same number happen at the same time. [] for none.'
	);
const shiftArgument = z
	.boolean()
	.describe(
		'true inserts its steps in the journey: from each number another Connection already has, the others go up by one.'
	);
const labelPosition = z
	.number()
	.min(0)
	.max(1)
	.describe(
		'How far along the drawn line its label is, from 0 (the start) to 1 (the arrow); null or left out of a new one: placed automatically, clear of boxes and other labels.'
	);
const anchorArgument = z.enum(ANCHORS);
const FROM_ANCHOR =
	'Where on the Component the end is attached: a side, or its first or last quarter (top-left: the top side, towards the left). The line is drawn from there around its two Components. Null or left out of a new one: automatic, the sides they face.';
const TO_ANCHOR = 'As from_anchor, for the end with the arrow.';
const runtimeArgument = z
	.enum(RUNTIMES)
	.describe(
		`What runs a service's or a job's code on the server (go and rust for native binaries). They take it whether or not they have a Skin, but it must be one a framework or library Skin runs on (nestjs: nodejs or bun; django: python), and an external service takes none.`
	);
/** Refuses to insert steps that would push another Connection's past the last number. */
function requireRoom(
	p: ProjectDocument,
	diagramId: string,
	connectionId: string,
	steps: readonly number[] | undefined
): void {
	const all = p.connectionSteps(diagramId);
	const own = steps ? (readSteps(steps) ?? []) : (all.get(connectionId) ?? []);
	if (own.length === 0) throw new ToolError('shift_steps inserts steps: give steps too.');
	if (shiftOthers(all.set(connectionId, own), connectionId) === null) {
		throw new ToolError(`No room to shift the other steps: the last one is ${MAX_STEP}.`);
	}
}
/** Room an Area drawn around elements leaves, under its label. */
const AREA_MARGIN = { top: 44, side: 24 };
const MAX_AREA_SIDE = 100_000;
// Bounds on what an agent sends, on top of the document size limit.
// Trimmed: a blank name would make an element no read shows.
const name = () => z.string().trim().min(1).max(200);
const cardinality = z
	.enum(CARDINALITIES)
	.describe('Merise Cardinality on the Leg next to this Entity.');
const typeArgument = z.string().describe(`Data type: ${DATA_TYPES_TEXT}. text unless given.`);
const checkText = z
	.string()
	.max(MAX_CHECK)
	.describe(
		'An SQL condition its values must meet, with the column names of get_mcd_sql (snake_case), written as CHECK (…): price >= 0. No ";" nor SQL comment outside quotes.'
	);
const commentText = z
	.string()
	.max(MAX_COMMENT)
	.describe('What it means, written in the SQL as COMMENT ON.');
const foreignKeyArgument = z
	.string()
	.nullable()
	.optional()
	.describe('The name of the foreign key it makes in the SQL; null for the generated one.');
const attributeInput = strict({
	name: name(),
	type: typeArgument.optional(),
	identifier: z.boolean().optional().describe('Part of the Identifier (Entities only).'),
	optional: z.boolean().optional().describe('The column accepts NULL.'),
	unique: z.boolean().optional().describe('UNIQUE in the SQL.'),
	check: checkText.optional(),
	comment: commentText.optional()
});

/** Refuses a Check the Project document would, before anything is written. */
function requireCheck(check: string | null | undefined) {
	const problem = check ? checkProblem(cleanCheck(check)) : null;
	if (problem) throw new ToolError(ENGLISH_PROBLEMS[problem]);
}

/** Refuses a foreign key name the Project document would, before anything is written. */
function requireForeignKeyName(name: string | null | undefined) {
	if (name && !isForeignKeyName(name)) throw new ToolError(ENGLISH_PROBLEMS.foreignKeyName);
}

/** Refuses NULL where the Project document would quietly drop it, so the agent knows it was not set. */
function requireNullable(identifier: boolean | undefined, type: string | undefined) {
	if (identifier) throw new ToolError('An Identifier never accepts NULL.');
	if (type === 'serial') {
		throw new ToolError('An auto-increment (serial) Attribute never accepts NULL.');
	}
}

/** Refuses new Attributes the Project document would not take as given, before anything is written. */
function requireAttributes(attributes: Partial<z.infer<typeof attributeInput>>[]) {
	for (const { type, check, identifier, optional } of attributes) {
		const kind = type === undefined ? undefined : parseDataType(type).kind;
		requireCheck(check);
		if (optional) requireNullable(identifier, kind);
	}
}

/** Refuses a call that gives nothing to change, naming what it takes. */
function requireChange(fields: Record<string, unknown>) {
	if (Object.values(fields).some((value) => value !== undefined)) return;
	throw new ToolError(`Give what to change: ${Object.keys(fields).join(', ')}.`);
}

// Room for an element plus an Association between two neighbours, as the app draws them.
export const SLOT = { width: 360, height: 220 };
const ROW_LENGTH = 1300;

/**
 * A free spot after the last element of the bottom row, starting a new row
 * below once the row is long: elements fill the Diagram row by row.
 */
export function freeSpot(drawn: DiagramNode[]): { x: number; y: number } {
	// An Area is behind: elements may go over it.
	const nodes = withoutAreas(drawn);
	if (nodes.length === 0) return { x: 0, y: 0 };
	const overlaps = (x: number, y: number) =>
		nodes.some((n) => Math.abs(n.x - x) < SLOT.width && Math.abs(n.y - y) < SLOT.height);
	const left = Math.min(...nodes.map((n) => n.x));
	const bottom = Math.max(...nodes.map((n) => n.y));
	// The bottom row: the elements level with the lowest one.
	const row = nodes.filter((n) => bottom - n.y < SLOT.height);
	let x = Math.max(...row.map((n) => n.x)) + SLOT.width;
	let y = Math.min(...row.map((n) => n.y));
	if (x - left > ROW_LENGTH) {
		x = left;
		y = bottom + SLOT.height;
	}
	while (overlaps(x, y)) x += SLOT.width;
	return { x, y };
}

const nodesOf = (project: ProjectDocument, diagramId: string, type?: string) =>
	project.nodes(diagramId).filter((n) => !type || n.type === type);

const zoneArgument = z.string().min(1).describe('Zone id or exact name.');
const zoneProviderArgument = z
	.enum(PROVIDERS)
	.describe(
		'The Provider of everything in the Zone, taken by Components that have none of their own.'
	);

/**
 * A free spot for an element of `size` among `nodes`: next to them, or under
 * them all when that spot falls on a Zone, which would then hold it.
 */
function spotAmong(nodes: DiagramNode[], size: { width: number; height: number }) {
	const spot = freeSpot(nodes);
	const zones = nodes.filter((n) => n.type === 'zone');
	if (!zones.some((zone) => overlaps({ ...spot, ...size }, nodeBox(zone, estimatedSize)))) {
		return spot;
	}
	const boxes = nodes.map((n) => nodeBox(n, estimatedSize));
	return {
		x: Math.min(...boxes.map((b) => b.x)),
		y: Math.max(...boxes.map((b) => b.y + b.height)) + SLOT.height / 2
	};
}

/**
 * Where a new element of `size` goes: among the others, or in a Zone after
 * its content, the Zone and the Zones around it growing to hold it.
 */
function placeNew(
	project: ProjectDocument,
	diagramId: string,
	size: { width: number; height: number },
	zoneId?: string,
	/** An element being moved, which does not count among the others. */
	moving?: string
): { x: number; y: number } {
	const nodes = nodesOf(project, diagramId).filter((n) => n.id !== moving);
	if (!zoneId) return spotAmong(nodes, size);
	const parents = zoneParents(nodes, estimatedSize);
	const zone = nodes.find((n) => n.id === zoneId)!;
	const content = nodes.filter((n) => parents.get(n.id) === zoneId);
	const spot = content.length
		? spotAmong(content, size)
		: { x: zone.x + ZONE_PADDING.side, y: zone.y + ZONE_PADDING.top };
	growToHold(project, diagramId, zoneId, { ...spot, ...size });
	return spot;
}

/** How far from its element a Note is tried, in this order. */
const NOTE_GAPS = [40, 20, 80, 120, 160];
/** The room a Note leaves around it, at least. */
const NOTE_CLEAR = 10;
/** How far a Note slides along its element's side at a time, when it has no room at its corner. */
const NOTE_SLIDE = 20;

/**
 * Where a Note about `target` goes: beside it in the same Zone, nearer to it
 * than to any other element, so that Tidy up keeps it there. A Zone without
 * room grows, right or down. Where everything is too tight, beside it but nearer
 * to another; surrounded, after the others.
 */
function placeBeside(
	project: ProjectDocument,
	diagramId: string,
	target: DiagramNode,
	size: { width: number; height: number }
): Point {
	const nodes = withoutAreas(nodesOf(project, diagramId));
	const parents = zoneParents(nodes, estimatedSize);
	const zoneId = parents.get(target.id);
	const around = new Set<string>();
	for (let at = zoneId; at; at = parents.get(at)) around.add(at);
	const others = nodes.filter((n) => n.id !== target.id && !around.has(n.id));
	const box = nodeBox(target, estimatedSize);
	// Tidy up leaves a Note in its Zone: only an element of the same one draws it away.
	type Nearest = 'of all' | 'in its Zone' | 'no';
	/** Whether a Note at `spot`, `gap` away from its element, is clear of `among`. */
	const isFree = (spot: Point, gap: number, among: DiagramNode[], nearest: Nearest) =>
		!among.some((n) => {
			const draws =
				!['note', 'zone', 'cif'].includes(n.type) &&
				(nearest === 'of all' || (nearest === 'in its Zone' && parents.get(n.id) === zoneId));
			const clear = draws ? Math.max(gap + 1, NOTE_CLEAR) : NOTE_CLEAR;
			return overlaps(nodeBox(n, estimatedSize), {
				x: spot.x - clear,
				y: spot.y - clear,
				width: size.width + 2 * clear,
				height: size.height + 2 * clear
			});
		});
	/** From its element's top or left end, in steps along a side `length` long and back past its start. */
	const along = (length: number, own: number, slides: boolean) => {
		const steps = [0];
		if (!slides) return steps;
		for (let step = NOTE_SLIDE; step < Math.max(length, own); step += NOTE_SLIDE) {
			if (step < length) steps.push(step);
			if (step < own) steps.push(-step);
		}
		return steps;
	};
	const rightAndUnder = (gap: number, slides: boolean): Point[] => [
		...along(box.height, size.height, slides).map((step) => ({
			x: box.x + box.width + gap,
			y: box.y + step
		})),
		...along(box.width, size.width, slides).map((step) => ({
			x: box.x + step,
			y: box.y + box.height + gap
		}))
	];
	const overAndLeft = (gap: number, slides: boolean): Point[] => [
		...along(box.width, size.width, slides).map((step) => ({
			x: box.x + step,
			y: box.y - size.height - gap
		})),
		...along(box.height, size.height, slides).map((step) => ({
			x: box.x - size.width - gap,
			y: box.y + step
		}))
	];
	const zone =
		zoneId &&
		nodeBox(
			nodes.find((n) => n.id === zoneId)!,
			estimatedSize
		);
	const held = zoneId && new Set(zoneContent(parents, zoneId));
	const content = others.filter((n) => held && held.has(n.id));
	const growing = (nearest: Nearest, slides: boolean) => {
		if (!zone) return undefined;
		for (const gap of NOTE_GAPS) {
			// Not past its top or left side: a Zone grows right and down only.
			const spot = rightAndUnder(gap, slides).find(
				(s) =>
					s.x >= zone.x + ZONE_PADDING.side &&
					s.y >= zone.y + ZONE_PADDING.top &&
					isFree(s, gap, content, nearest)
			);
			if (spot) return spot;
		}
	};
	for (const nearest of ['of all', 'in its Zone', 'no'] as const) {
		for (const slides of [false, true]) {
			for (const gap of NOTE_GAPS) {
				const spot = [...rightAndUnder(gap, slides), ...overAndLeft(gap, slides)].find(
					(s) => (!zone || inside({ ...s, ...size }, zone)) && isFree(s, gap, others, nearest)
				);
				if (spot) return spot;
			}
			const spot = growing(nearest, slides);
			if (!spot) continue;
			growToHold(project, diagramId, zoneId!, { ...spot, ...size });
			return spot;
		}
	}
	// Surrounded: after the others, as any new element.
	return placeNew(project, diagramId, size, zoneId);
}

/** What to tell of a Note that found no room beside `target`: Tidy up will keep it elsewhere. */
function strayHint(nodes: DiagramNode[], noteId: string, target: DiagramNode) {
	// Tidy up keeps no Note beside a Zone or a CIF: near one, it is where it was asked.
	if (target.type === 'zone' || target.type === 'cif') return undefined;
	const beside = elementOfNote(nodes, noteId);
	if (beside === target.id) return undefined;
	const nameOf = (id: string) => String(nodes.find((n) => n.id === id)?.name ?? id);
	const where = beside ? `it is nearer to "${nameOf(beside)}"` : 'it is far from it';
	return {
		hint: `No room for the Note beside "${nameOf(target.id)}": ${where}. Move it, or what surrounds it, with move_elements.`
	};
}

/**
 * Grows a Zone, then each Zone around it, to hold `box` and what it held.
 * What lies across or beyond a growing edge moves by as much (a Zone with its
 * content), so that no Zone takes in an element it did not hold, nor loses one.
 */
function growToHold(
	project: ProjectDocument,
	diagramId: string,
	zoneId: string,
	box: Box,
	/** The element the room is for, when it is already drawn: never pushed. */
	keep?: string
): void {
	// Who holds what before anything moves: pushing must not change it.
	const parents = zoneParents(nodesOf(project, diagramId), estimatedSize);
	const ancestors = (id: string) => {
		const found: string[] = [];
		for (let up = parents.get(id); up; up = parents.get(up)) found.push(up);
		return found;
	};
	let extra: Box[] = [box];
	for (let at: string | undefined = zoneId; at; at = parents.get(at)) {
		const nodes = nodesOf(project, diagramId);
		const boxes = new Map(nodes.map((n) => [n.id, nodeBox(n, estimatedSize)]));
		const zone = boxes.get(at)!;
		const held = [
			...nodes.filter((n) => parents.get(n.id) === at).map((n) => boxes.get(n.id)!),
			...extra
		];
		extra = [];
		const right = zone.x + zone.width;
		const bottom = zone.y + zone.height;
		const dx = Math.max(0, ...held.map((b) => b.x + b.width + ZONE_PADDING.side - right));
		const dy = Math.max(0, ...held.map((b) => b.y + b.height + ZONE_PADDING.side - bottom));
		if (dx === 0 && dy === 0) continue;
		const around = new Set([at, ...zoneContent(parents, at), ...ancestors(at)]);
		if (keep) around.add(keep);
		const own = new Map<string, Point>();
		for (const n of nodes) {
			if (around.has(n.id)) continue;
			const b = boxes.get(n.id)!;
			own.set(n.id, { x: b.x + b.width > right ? dx : 0, y: b.y + b.height > bottom ? dy : 0 });
		}
		// An element moves at least as much as the Zones holding it, so it stays in them.
		const pushes = nodes.flatMap((n) => {
			const offset = own.get(n.id);
			if (!offset) return [];
			let { x, y } = offset;
			for (const up of ancestors(n.id)) {
				x = Math.max(x, own.get(up)?.x ?? 0);
				y = Math.max(y, own.get(up)?.y ?? 0);
			}
			return x || y ? [{ id: n.id, x: n.x + x, y: n.y + y }] : [];
		});
		if (pushes.length) project.moveNodes(diagramId, pushes);
		project.setZoneBox(diagramId, at, {
			...zone,
			width: zone.width + dx,
			height: zone.height + dy
		});
	}
}

function addAttributes(
	project: ProjectDocument,
	diagramId: string,
	nodeId: string,
	attributes: z.infer<typeof attributeInput>[]
) {
	for (const input of attributes) {
		const id = project.addAttribute(diagramId, nodeId, input.name);
		if (input.type) project.setAttributeType(diagramId, nodeId, id, parseDataType(input.type));
		if (input.identifier) project.toggleIdentifier(diagramId, nodeId, id);
		if (input.optional) project.setAttributeOptional(diagramId, nodeId, id, true);
		if (input.unique) project.setAttributeUnique(diagramId, nodeId, id, true);
		if (input.check) project.setAttributeCheck(diagramId, nodeId, id, input.check);
		if (input.comment) project.setAttributeComment(diagramId, nodeId, id, input.comment);
	}
}

/** Why a type refuses a Skin, listing the ones it offers; a Disk offers none. */
function skinRefusal(skin: string, type: ComponentType): string {
	const offered: readonly string[] = SKIN_IDS[type];
	if (offered.length === 0) return `A ${type} takes no Skin.`;
	// Runtimes were Service Skins once: point an agent that remembers them to the right field.
	const runtime =
		takesRuntime(type) && (RUNTIMES as readonly string[]).includes(skin)
			? ` "${skin}" is a ${type}'s runtime: set it with runtime.`
			: '';
	return `No "${skin}" Skin for a ${type}.${runtime} Skins: ${['generic', ...offered].join(', ')}.`;
}

/** `none` clears a field. */
const orNull = <T extends string>(value: T | 'none') => (value === 'none' ? null : value);

/** What shows on a Component beyond its type and name. */
type Look = {
	skin?: string;
	runtime?: Runtime | 'none';
	hosting?: Hosting | 'none';
	provider?: Provider | 'none';
	disk_kind?: DiskKind | 'none';
	job_kind?: JobKind | 'none';
};

/**
 * Refuses a Skin and a Runtime that do not go together once the call is applied, `was`
 * being the Component's before it. Only a call that sets one of them is checked: an
 * older pair that does not fit can still be renamed or moved.
 */
function requireFit(
	type: ComponentType,
	look: Look,
	was: { skin?: string | null; runtime?: string }
) {
	if (!look.skin && !look.runtime) return;
	const skin = look.skin ? (look.skin === 'generic' ? null : look.skin) : was.skin;
	const runtime = look.runtime ? orNull(look.runtime) : was.runtime;
	const runtimes = skinRuntimes(type, skin);
	if (!runtime || runtimes === null || runtimes.includes(runtime as Runtime)) return;
	const name = SKIN_LOOKS[skin as SkinId].name;
	throw new ToolError(
		runtimes.length === 0
			? `${name} takes no runtime: give runtime "none" with it.`
			: `${name} runs on ${runtimes.join(', ')}.${look.skin ? '' : ` Give skin "generic", or one that runs on ${runtime}, with it.`}`
	);
}

/** Refuses what a Component of this type does not take, before anything is written. */
function requireLook(type: ComponentType, look: Look) {
	// Clearing is harmless: an agent resetting every Component must not stop at a Person.
	const gives = (value?: string) => Boolean(value) && value !== 'none';
	const { skin } = look;
	if (skin && skin !== 'generic' && !skinFits(type, skin)) {
		throw new ToolError(skinRefusal(skin, type));
	}
	if (gives(look.disk_kind) && type !== 'disk') {
		throw new ToolError('Only a disk has a disk_kind.');
	}
	if (gives(look.job_kind) && type !== 'job') {
		throw new ToolError('Only a job has a job_kind.');
	}
	if (gives(look.runtime) && !takesRuntime(type)) {
		throw new ToolError('Only a service or a job has a runtime.');
	}
	if (gives(look.hosting) && !takesHosting(type)) throw new ToolError(`A ${type} has no hosting.`);
	if (gives(look.provider) && !takesProvider(type)) {
		throw new ToolError(`A ${type} has no provider.`);
	}
}

function applyLook(project: ProjectDocument, diagramId: string, id: string, look: Look) {
	const { skin, runtime, hosting, provider, disk_kind: diskKind, job_kind: jobKind } = look;
	if (skin) project.setSkin(diagramId, id, skin === 'generic' ? null : skin);
	if (runtime) project.setRuntime(diagramId, id, orNull(runtime));
	if (hosting) project.setHosting(diagramId, id, orNull(hosting));
	if (provider) project.setProvider(diagramId, id, orNull(provider));
	if (diskKind) project.setDiskKind(diagramId, id, orNull(diskKind));
	if (jobKind) project.setJobKind(diagramId, id, orNull(jobKind));
}

/** The write tools: each call is one transaction that open browsers receive live. */
export function registerWriteTools(tool: RegisterTool, access: ProjectAccess) {
	tool(
		'add_diagram',
		'Adds a Diagram to the Project: a System design diagram or an MCD.',
		{ project: projectArgument, kind: z.enum(['system', 'mcd']), name: name() },
		({ project, kind, name }) => access.write(project, (p) => ({ id: p.addDiagram(kind, name) }))
	);

	tool(
		'duplicate_diagram',
		'Adds a copy of a Diagram right after it, its elements with ids of their own (get_diagram gives them; Attributes keep theirs); named after it, or as given.',
		{ project: projectArgument, diagram: diagramArgument, name: name().optional() },
		({ project, diagram, name }) =>
			// On a copy first: it may add as much as the Project holds.
			access.writeCopy(project, async (p) => {
				const id = p.duplicateDiagram(pickDiagram(p, diagram).id, name);
				return { id, name: p.diagram(id)!.name };
			})
	);

	tool(
		'delete_diagram',
		'Deletes a Diagram of the Project and everything in it.',
		{ project: projectArgument, diagram: diagramArgument },
		({ project, diagram }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram);
				p.deleteDiagram(d.id);
				return { deleted: d.id };
			})
	);

	tool(
		'add_component',
		'Adds a Component to a System design diagram, placed next to the others. After adding several, call layout_diagram.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			type: componentTypeArgument,
			name: name(),
			skin: z
				.string()
				.min(1)
				.optional()
				.describe(
					`A product or framework, e.g. postgresql, redis, kafka, nginx. A service's Skin is its framework (${SERVICE_FRAMEWORKS.join(', ')}), a product (caddy, vaultwarden…) or an external service (${SERVICE_SAAS.join(', ')}), which leaves its hosting to you; a web app, front end included, is a service. A job's is what runs it: ${SKIN_IDS.job.join(', ')}. A database's is a product, or its kind when none is chosen: ${DATABASE_KINDS.join(', ')}. A client is what the end user runs it in: browser, android, ios, desktop.`
				),
			runtime: runtimeArgument.optional(),
			hosting: hostingArgument.optional(),
			provider: providerArgument.optional(),
			disk_kind: z
				.enum(DISK_KINDS)
				.optional()
				.describe('For a disk: physical storage attached to a machine.'),
			job_kind: jobKindArgument.optional(),
			zone: zoneArgument.optional().describe('Zone id or exact name to place the Component in.')
		},
		({ project, diagram, type, name, zone, ...look }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'system');
				// Checked before anything is drawn: a refused call leaves the Diagram as it was.
				requireLook(type, look);
				requireFit(type, look, {});
				const zoneId = zone ? pick(nodesOf(p, d.id, 'zone'), zone, 'zone').id : undefined;
				const size = estimatedSize({
					id: '',
					type: 'component',
					x: 0,
					y: 0,
					name,
					componentType: type,
					skin: look.skin && look.skin !== 'generic' ? look.skin : null,
					runtime: look.runtime,
					diskKind: look.disk_kind,
					jobKind: look.job_kind
				});
				const { x, y } = placeNew(p, d.id, size, zoneId);
				const id = p.addComponent(d.id, type, name, x, y);
				applyLook(p, d.id, id, look);
				return { id };
			})
	);

	tool(
		'add_zone',
		"Adds a Zone to a System design diagram: a named area (region, VPC, subnet…) that groups the Components drawn inside it, possibly inside another Zone. Put Components in it with add_component's zone, then call layout_diagram to fit it around them.",
		{
			project: projectArgument,
			diagram: diagramArgument,
			name: name(),
			zone: zoneArgument.optional().describe('The Zone to nest this one in.'),
			provider: zoneProviderArgument.optional()
		},
		({ project, diagram, name, zone, provider }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'system');
				const parent = zone ? pick(nodesOf(p, d.id, 'zone'), zone, 'zone').id : undefined;
				const { x, y } = placeNew(p, d.id, ZONE_DEFAULT, parent);
				const id = p.addZone(d.id, x, y, ZONE_DEFAULT.width, ZONE_DEFAULT.height, name);
				if (provider) p.setProvider(d.id, id, provider);
				return { id };
			})
	);

	tool(
		'set_zone',
		'Renames, moves, resizes a Zone or sets its Provider ("none" clears it). Moving it takes along everything it holds; resizing leaves its content in place, so it may then hold more or less.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			zone: zoneArgument,
			name: name().optional(),
			x: z.number().optional(),
			y: z.number().optional(),
			width: z.number().min(1).optional(),
			height: z.number().min(1).optional(),
			provider: z.enum([...PROVIDERS, 'none']).optional()
		},
		({ project, diagram, zone, name, x, y, width, height, provider }) =>
			access.write(project, (p) => {
				requireChange({ name, x, y, width, height, provider });
				const d = pickDiagram(p, diagram, 'system');
				const nodes = nodesOf(p, d.id);
				const target = pick(
					nodes.filter((n) => n.type === 'zone'),
					zone,
					'zone'
				) as ZoneNode;
				if (name) p.renameNode(d.id, target.id, name);
				if (provider) p.setProvider(d.id, target.id, orNull(provider));
				const to = { x: x ?? target.x, y: y ?? target.y };
				if (to.x !== target.x || to.y !== target.y) {
					const dx = Math.round(to.x) - target.x;
					const dy = Math.round(to.y) - target.y;
					const carried = zoneContent(zoneParents(nodes, estimatedSize), target.id);
					p.moveNodes(d.id, [
						{ id: target.id, ...to },
						...carried.map((id) => {
							const node = nodes.find((n) => n.id === id)!;
							return { id, x: node.x + dx, y: node.y + dy };
						})
					]);
				}
				p.setZoneBox(d.id, target.id, {
					x: Math.round(to.x),
					y: Math.round(to.y),
					width: width ?? target.width,
					height: height ?? target.height
				});
				return { id: target.id };
			})
	);

	tool(
		'set_component',
		'Changes a Component in place, keeping its id and Connections; fields left out stay as they are, but a new type drops what it does not take: a Skin it lacks, the runtime off service and job, the disk_kind off disk, the job_kind off job, hosting and provider to or from person and client, hosting to or from disk. Its place: x and y, or a zone to move it into (after its content, the Zone growing), or zone "none" to move it out of every Zone; a position or a zone, not both.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			component: z.string().describe('Component id or exact name.'),
			type: componentTypeArgument.optional(),
			name: name().optional(),
			skin: z
				.string()
				.min(1)
				.optional()
				.describe(
					'A product or framework its type offers (a refusal lists them), or "generic". What runs a service or a job is its runtime.'
				),
			runtime: z
				.enum([...RUNTIMES, 'none'])
				.optional()
				.describe(`Services and jobs only. ${runtimeArgument.description} "none" clears it.`),
			hosting: z
				.enum([...HOSTINGS, 'none'])
				.optional()
				.describe(`${hostingArgument.description} "none" clears it.`),
			provider: z
				.enum([...PROVIDERS, 'none'])
				.optional()
				.describe(
					'Whose infrastructure the Component runs on, with any Hosting. "none" clears it: it then takes the Provider of its Zone if any.'
				),
			disk_kind: z
				.enum([...DISK_KINDS, 'none'])
				.optional()
				.describe('Disks only. "none" clears it.'),
			job_kind: z
				.enum([...JOB_KINDS, 'none'])
				.optional()
				.describe(`Jobs only. ${jobKindArgument.description} "none" clears it.`),
			x: z.number().optional(),
			y: z.number().optional(),
			zone: z
				.string()
				.optional()
				.describe('Zone id or exact name, or "none" for outside every Zone.')
		},
		({ project, diagram, component, type, name, x, y, zone, ...look }) =>
			access.write(project, (p) => {
				// Checked before anything changes: a refused call leaves the Diagram as it was.
				if (zone !== undefined && (x !== undefined || y !== undefined)) {
					throw new ToolError('Give a position or a zone, not both.');
				}
				// Not a success that did nothing: a misnamed field would go unnoticed.
				if ([type, name, x, y, zone, ...Object.values(look)].every((v) => v === undefined)) {
					throw new ToolError(
						'Give what to change: type, name, skin, runtime, hosting, provider, disk_kind, job_kind, x, y or zone.'
					);
				}
				const d = pickDiagram(p, diagram, 'system');
				const target = pick(nodesOf(p, d.id, 'component'), component, 'component');
				// With the type the call gives: a new type and what goes with it come together.
				const newType = type ?? (target.componentType as ComponentType);
				requireLook(newType, look);
				// What the new type keeps of the Component's Skin and Runtime.
				const [skin, runtime] = [target.skin, target.runtime] as [unknown, unknown];
				requireFit(newType, look, {
					skin: typeof skin === 'string' && skinFits(newType, skin) ? skin : null,
					runtime: typeof runtime === 'string' && takesRuntime(newType) ? runtime : undefined
				});
				const zones = nodesOf(p, d.id, 'zone');
				// A Zone really named "none" wins over the "outside every Zone" meaning.
				const outside = zone === 'none' && !zones.some((z) => z.id === zone || z.name === zone);
				const zoneId = zone !== undefined && !outside ? pick(zones, zone, 'zone').id : undefined;
				const parentBefore = zoneParents(nodesOf(p, d.id), estimatedSize).get(target.id);

				if (type) p.setComponentType(d.id, target.id, type);
				if (name) p.renameNode(d.id, target.id, name);
				applyLook(p, d.id, target.id, look);

				if (x !== undefined || y !== undefined) {
					p.moveNode(d.id, target.id, x ?? target.x, y ?? target.y);
					return { id: target.id };
				}
				const nodes = nodesOf(p, d.id);
				const now = nodes.find((n) => n.id === target.id)!;
				const [was, size] = [estimatedSize(target), estimatedSize(now)];
				const isBigger = size.width > was.width || size.height > was.height;
				if (zoneId || outside) {
					// Where it lies with its new box: a smaller one may fit in a Zone it overflowed, a
					// bigger one overflow the Zone it is asked to stay in, which grows instead.
					const parent = zoneParents(nodes, estimatedSize).get(target.id);
					const stays = zoneId === parent || (isBigger && zoneId === parentBefore && zoneId);
					if (!stays) {
						const spot = placeNew(p, d.id, size, zoneId, target.id);
						p.moveNode(d.id, target.id, spot.x, spot.y);
						return { id: target.id };
					}
				}
				// Not moved, so its routes stay: its Zone grows rather than lose it.
				if (parentBefore && isBigger && !outside) {
					growToHold(p, d.id, parentBefore, nodeBox(now, estimatedSize), target.id);
				}
				return { id: target.id };
			})
	);

	tool(
		'connect_components',
		'Draws a directed Connection between two Components, from the one that initiates (the caller, the client) to the one it reaches, with an optional label (HTTP, gRPC…) and Flow, dashed when asynchronous, numbered with its steps in a journey.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			from: z.string().describe('Component id or exact name.'),
			to: z.string().describe('Component id or exact name.'),
			label: z.string().max(200).optional(),
			flow: flowArgument.optional(),
			async: asyncArgument.optional(),
			steps: stepsArgument.optional(),
			shift_steps: shiftArgument.optional(),
			label_position: labelPosition.optional(),
			from_anchor: anchorArgument.optional().describe(FROM_ANCHOR),
			to_anchor: anchorArgument.optional().describe(TO_ANCHOR)
		},
		({
			project,
			diagram,
			from,
			to,
			label,
			flow,
			async: isAsync,
			steps,
			shift_steps: shift,
			label_position: position,
			...anchors
		}) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'system');
				const components = nodesOf(p, d.id, 'component');
				const source = pick(components, from, 'component');
				const target = pick(components, to, 'component');
				if (shift) requireRoom(p, d.id, 'new', steps);
				const id = p.addConnection(d.id, source.id, target.id);
				if (!id) throw new ToolError('A Component cannot connect to itself.');
				if (label) p.setEdgeLabel(d.id, id, label);
				if (flow) p.setConnectionFlow(d.id, id, flow);
				if (isAsync) p.setConnectionAsync(d.id, id, true);
				if (steps) p.setConnectionSteps(d.id, id, steps);
				if (shift) p.shiftOtherSteps(d.id, id);
				if (position !== undefined) p.setLabelPosition(d.id, id, position);
				const { from_anchor: fromAnchor, to_anchor: toAnchor } = anchors;
				if (fromAnchor) p.attachConnection(d.id, id, 'source', source.id, fromAnchor);
				if (toAnchor) p.attachConnection(d.id, id, 'target', target.id, toAnchor);
				return { id };
			})
	);

	tool(
		'set_connection',
		'Changes a Connection in place: its label ("" clears it), its Flow ("none" clears it), whether it is asynchronous, its steps in a journey ([] clears them), where its label is, and what its ends are attached to: from or to moves an end to another Component, at an automatic place unless its anchor is given.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			connection: z.string().describe('Connection id, from get_diagram.'),
			label: z.string().max(200).optional(),
			flow: z
				.enum([...FLOWS, 'none'])
				.optional()
				.describe(
					'What the data does, seen from the Component the arrow starts at (who initiates): read (it comes back), write (it goes to the target), read-write; none clears it.'
				),
			async: asyncArgument.optional(),
			steps: stepsArgument.optional(),
			shift_steps: shiftArgument.optional(),
			label_position: labelPosition.nullable().optional(),
			from: z.string().optional().describe('Component id or exact name it starts at.'),
			to: z.string().optional().describe('Component id or exact name it reaches.'),
			from_anchor: anchorArgument.nullable().optional().describe(FROM_ANCHOR),
			to_anchor: anchorArgument.nullable().optional().describe(TO_ANCHOR)
		},
		({
			project,
			diagram,
			connection,
			label,
			flow,
			async: isAsync,
			steps,
			shift_steps: shift,
			label_position: position,
			from,
			to,
			...anchors
		}) =>
			access.write(project, (p) => {
				const { from_anchor: fromAnchor, to_anchor: toAnchor } = anchors;
				const given = [
					label,
					flow,
					isAsync,
					steps,
					shift,
					position,
					from,
					to,
					fromAnchor,
					toAnchor
				];
				if (given.every((v) => v === undefined)) {
					throw new ToolError(
						'Give a label, a flow, async, steps, shift_steps, a label_position, from, to, from_anchor or to_anchor.'
					);
				}
				const d = pickDiagram(p, diagram, 'system');
				const nodes = nodesOf(p, d.id);
				const nameOf = (id: string) => String(nodes.find((n) => n.id === id)?.name ?? id);
				const connections = p.edges(d.id).filter((e) => e.type === 'connection');
				const target = connections.find((e) => e.id === connection);
				if (!target) {
					// Connections have no name: list them by their ends.
					const candidates = connections.map((e) => {
						const ends = `${nameOf(e.source)} → ${nameOf(e.target)}`;
						return { name: ends, text: `${e.id} (${ends})` };
					});
					throw new ToolError(`No connection "${connection}". ${known(candidates, connection)}`);
				}
				// Checked before anything is written: where both ends will be.
				const components = nodes.filter((n) => n.type === 'component');
				const ends = {
					source: from === undefined ? target.source : pick(components, from, 'component').id,
					target: to === undefined ? target.target : pick(components, to, 'component').id
				};
				const moves = {
					source: ends.source !== target.source,
					target: ends.target !== target.target
				};
				if ((moves.source || moves.target) && ends.source === ends.target) {
					throw new ToolError('A Component cannot connect to itself.');
				}
				if (shift) requireRoom(p, d.id, target.id, steps);
				// On another Component, an end is automatic unless its anchor is given.
				p.attachEnds(
					d.id,
					target.id,
					{ componentId: ends.source, anchor: moves.source ? (fromAnchor ?? null) : fromAnchor },
					{ componentId: ends.target, anchor: moves.target ? (toAnchor ?? null) : toAnchor }
				);
				if (label !== undefined) p.setEdgeLabel(d.id, target.id, label);
				if (flow) p.setConnectionFlow(d.id, target.id, orNull(flow));
				if (isAsync !== undefined) p.setConnectionAsync(d.id, target.id, isAsync);
				if (steps) p.setConnectionSteps(d.id, target.id, steps);
				if (shift) p.shiftOtherSteps(d.id, target.id);
				if (position !== undefined) p.setLabelPosition(d.id, target.id, position);
				return { id: target.id };
			})
	);

	tool(
		'add_note',
		'Writes a Note on a Diagram (either kind): free text on a sticky note that explains the Diagram (a schedule, a constraint) without being part of it. Placed beside the element given in near, a hint saying when there was no room for it, else in a free spot; layout_diagram keeps a Note beside the element it is nearest to.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			text: z.string().max(2000),
			color: z.enum(NOTE_COLORS).optional().describe('The paper, yellow by default.'),
			near: z
				.string()
				.min(1)
				.optional()
				.describe('Element id or exact name to place the Note beside.')
		},
		({ project, diagram, text, color, near }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram);
				const nodes = nodesOf(p, d.id);
				const target =
					near !== undefined
						? pick(
								withoutAreas(nodes).filter((n) => n.type !== 'note'),
								near,
								'element'
							)
						: undefined;
				const spot = target
					? placeBeside(p, d.id, target, noteSize(text))
					: d.kind === 'system'
						? spotAmong(nodes, noteSize(text))
						: freeSpot(nodes);
				const id = p.addNote(d.id, spot.x, spot.y, text);
				if (color) p.setNoteColor(d.id, id, color);
				return { id, ...(target && strayHint(nodesOf(p, d.id), id, target)) };
			})
	);

	tool(
		'set_note',
		'Rewrites a Note, recolors it or sets its width (its height follows its text).',
		{
			project: projectArgument,
			diagram: diagramArgument,
			note: z.string().describe('Note id, from get_diagram.'),
			text: z.string().max(2000).optional(),
			color: z.enum(NOTE_COLORS).optional(),
			width: z
				.number()
				.min(NOTE_WIDTHS.min)
				.max(NOTE_WIDTHS.max)
				.optional()
				.describe(
					`In pixels, ${NOTE_WIDTHS.min} to ${NOTE_WIDTHS.max}; ${NOTE_WIDTHS.default} by default.`
				)
		},
		({ project, diagram, note, text, color, width }) =>
			access.write(project, (p) => {
				if (text === undefined && !color && width === undefined) {
					throw new ToolError('Give a text, a color or a width.');
				}
				const d = pickDiagram(p, diagram);
				const notes = nodesOf(p, d.id, 'note');
				const target = notes.find((n) => n.id === note);
				if (!target) {
					const candidates = notes.map((n) => ({ name: String(n.text), text: n.id }));
					throw new ToolError(`No note "${note}". ${known(candidates, note)}`);
				}
				if (text !== undefined) p.setNoteText(d.id, target.id, text);
				if (color) p.setNoteColor(d.id, target.id, color);
				if (width !== undefined) p.setNoteWidth(d.id, target.id, target.x, width);
				return { id: target.id };
			})
	);

	const areaBox = {
		x: z.number().optional(),
		y: z.number().optional(),
		width: z.number().min(AREA_MIN.width).max(MAX_AREA_SIDE).optional(),
		height: z.number().min(AREA_MIN.height).max(MAX_AREA_SIDE).optional()
	};
	const areaColor = z.enum(AREA_COLORS).describe('A light color, blue by default.');
	const areaLabelText = z.string().max(MAX_AREA_LABEL);

	tool(
		'add_area',
		'Draws an Area on an MCD: a light colored rectangle behind everything, with an optional label, to point at a part of the model. Give around (elements to draw it around) or x, y, width and height. It holds nothing: it stays where it is when elements move, and layout_diagram leaves it alone, so add Areas after the layout.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			label: areaLabelText.optional(),
			color: areaColor.optional(),
			around: z
				.array(z.string())
				.min(1)
				.max(500)
				.optional()
				.describe('Element ids or exact names.'),
			...areaBox
		},
		({ project, diagram, label = '', color, around, x, y, width, height }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'mcd');
				const given = [x, y, width, height];
				let box: Box;
				if (around) {
					if (given.some((v) => v !== undefined)) {
						throw new ToolError('Give around, or x, y, width and height, not both.');
					}
					const nodes = withoutAreas(nodesOf(p, d.id));
					const boxes = around.map((e) => nodeBox(pick(nodes, e, 'element'), estimatedSize));
					const left = Math.min(...boxes.map((b) => b.x)) - AREA_MARGIN.side;
					const top = Math.min(...boxes.map((b) => b.y)) - AREA_MARGIN.top;
					box = {
						x: left,
						y: top,
						width: Math.max(...boxes.map((b) => b.x + b.width)) + AREA_MARGIN.side - left,
						height: Math.max(...boxes.map((b) => b.y + b.height)) + AREA_MARGIN.side - top
					};
				} else {
					if (x === undefined || y === undefined || width === undefined || height === undefined) {
						throw new ToolError('Give around, or x, y, width and height.');
					}
					box = { x, y, width, height };
				}
				const id = p.addArea(d.id, box, label);
				if (color) p.setAreaColor(d.id, id, color);
				return { id };
			})
	);

	tool(
		'set_area',
		'Changes an Area of an MCD: its label ("" for none), its color, its place and size. Fields left out stay as they are.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			area: z.string().describe('Area id, from get_diagram, or exact label.'),
			label: areaLabelText.optional(),
			color: areaColor.optional(),
			...areaBox
		},
		({ project, diagram, area, label, color, ...box }) =>
			access.write(project, (p) => {
				if ([label, color, ...Object.values(box)].every((v) => v === undefined)) {
					throw new ToolError('Give a label, a color, x, y, width or height.');
				}
				const d = pickDiagram(p, diagram, 'mcd');
				const areas = areasInOrder(nodesOf(p, d.id));
				const { id } = pick(
					areas.map((a) => ({ id: a.id, name: a.label || undefined, type: a.type })),
					area,
					'area'
				);
				const { x, y, width, height } = areas.find((a) => a.id === id)!;
				if (label !== undefined) p.setAreaLabel(d.id, id, label);
				if (color) p.setAreaColor(d.id, id, color);
				if (Object.values(box).some((v) => v !== undefined)) {
					p.setAreaBox(d.id, id, {
						x: box.x ?? x,
						y: box.y ?? y,
						width: box.width ?? width,
						height: box.height ?? height
					});
				}
				return { id };
			})
	);

	tool(
		'add_entity',
		'Adds an Entity to an MCD, placed next to the others. Without an identifier Attribute it gets an auto-increment id. After adding several, call layout_diagram.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			name: name(),
			attributes: z.array(attributeInput).max(100).optional()
		},
		({ project, diagram, name, attributes = [] }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'mcd');
				requireAttributes(attributes);
				const { x, y } = freeSpot(nodesOf(p, d.id));
				const id = p.addEntity(d.id, x, y, name);
				if (attributes.some((a) => a.identifier)) {
					const defaultId = (p.nodes(d.id).find((n) => n.id === id)!.attributes as Attribute[])[0];
					p.removeAttribute(d.id, id, defaultId.id);
				}
				addAttributes(p, d.id, id, attributes);
				return { id };
			})
	);

	tool(
		'add_attribute',
		'Adds an Attribute to an Entity or an Association of an MCD.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			element: z.string().describe('Entity or Association id or exact name.'),
			attribute: attributeInput
		},
		({ project, diagram, element, attribute }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'mcd');
				requireAttributes([attribute]);
				const target = pick(
					nodesOf(p, d.id).filter((n) => n.type === 'entity' || n.type === 'association'),
					element,
					'element'
				);
				if (attribute.identifier && target.type !== 'entity') {
					throw new ToolError('Only an Entity has an Identifier.');
				}
				addAttributes(p, d.id, target.id, [attribute]);
				const attributes = p.nodes(d.id).find((n) => n.id === target.id)!.attributes as Attribute[];
				return { id: attributes.at(-1)!.id };
			})
	);

	const attributeTarget = (
		p: ProjectDocument,
		diagram: string,
		element: string,
		attribute: string
	) => {
		const d = pickDiagram(p, diagram, 'mcd');
		const target = pick(
			nodesOf(p, d.id).filter((n) => n.type === 'entity' || n.type === 'association'),
			element,
			'element'
		);
		const found = pick(target.attributes as Attribute[], attribute, 'attribute');
		return { diagramId: d.id, target, attribute: found };
	};
	const attributeArguments = {
		project: projectArgument,
		diagram: diagramArgument,
		element: z.string().describe('Entity or Association id or exact name.'),
		attribute: z.string().describe('Attribute id or exact name within the element.')
	};

	tool(
		'set_attribute',
		'Changes an Attribute of an Entity or an Association: its name, Data type, part of the Identifier (Entities only; an Identifier is never optional), whether it accepts NULL, UNIQUE, CHECK and COMMENT ON in the SQL, its position in the list. Fields left out stay as they are.',
		{
			...attributeArguments,
			name: name().optional(),
			type: typeArgument.optional(),
			identifier: z.boolean().optional().describe('Part of the Identifier (Entities only).'),
			optional: z.boolean().optional().describe('The column accepts NULL.'),
			unique: z.boolean().optional().describe('UNIQUE in the SQL.'),
			check: checkText.nullable().optional(),
			comment: commentText.nullable().optional(),
			position: z
				.number()
				.int()
				.optional()
				.describe('Its place in the list, from 1; beyond the ends, first or last.')
		},
		({ project, diagram, element, attribute, ...fields }) =>
			access.write(project, (p) => {
				const { name, type, identifier, optional, position, unique, check, comment } = fields;
				requireChange({ name, type, identifier, optional, unique, check, comment, position });
				const {
					diagramId,
					target,
					attribute: found
				} = attributeTarget(p, diagram, element, attribute);
				if (identifier && target.type !== 'entity') {
					throw new ToolError('Only an Entity has an Identifier.');
				}
				const dataType = type === undefined ? undefined : parseDataType(type);
				requireCheck(check);
				if (optional) {
					requireNullable(identifier ?? found.identifier, (dataType ?? found.type).kind);
				}
				const id = found.id;
				if (name !== undefined) p.renameAttribute(diagramId, target.id, id, name);
				if (dataType) p.setAttributeType(diagramId, target.id, id, dataType);
				if (identifier !== undefined && identifier !== found.identifier) {
					p.toggleIdentifier(diagramId, target.id, id);
				}
				if (optional !== undefined) p.setAttributeOptional(diagramId, target.id, id, optional);
				if (unique !== undefined) p.setAttributeUnique(diagramId, target.id, id, unique);
				if (check !== undefined) p.setAttributeCheck(diagramId, target.id, id, check ?? '');
				if (comment !== undefined) p.setAttributeComment(diagramId, target.id, id, comment ?? '');
				if (position !== undefined) p.moveAttributeTo(diagramId, target.id, id, position - 1);
				return { id };
			})
	);

	tool(
		'remove_attribute',
		'Removes an Attribute from an Entity or an Association.',
		attributeArguments,
		({ project, diagram, element, attribute }) =>
			access.write(project, (p) => {
				const {
					diagramId,
					target,
					attribute: found
				} = attributeTarget(p, diagram, element, attribute);
				p.removeAttribute(diagramId, target.id, found.id);
				return { deleted: found.id };
			})
	);

	tool(
		'set_entity',
		"Changes an Entity or an Association: its name, its Comment (COMMENT ON in the SQL), and an Entity's Unique groups (its Attributes unique together; one alone is set_attribute unique). Fields left out stay as they are.",
		{
			project: projectArgument,
			diagram: diagramArgument,
			element: z.string().describe('Entity or Association id or exact name.'),
			name: name().optional(),
			comment: commentText.nullable().optional(),
			unique_groups: z
				.array(z.array(z.string()).min(2).max(100))
				.max(100)
				.optional()
				.describe('All the groups, each of Attribute ids or exact names; [] for none.')
		},
		({ project, diagram, element, name, comment, unique_groups: groups }) =>
			access.write(project, (p) => {
				requireChange({ name, comment, unique_groups: groups });
				const d = pickDiagram(p, diagram, 'mcd');
				const target = pick(
					nodesOf(p, d.id).filter((n) => n.type === 'entity' || n.type === 'association'),
					element,
					'element'
				);
				if (groups && target.type !== 'entity') {
					throw new ToolError('Only an Entity has Unique groups.');
				}
				const attributes = target.attributes as Attribute[];
				const ids = groups?.map((group) => {
					const found = [...new Set(group.map((a) => pick(attributes, a, 'attribute').id))];
					if (found.length < 2) throw new ToolError('A Unique group is of two Attributes or more.');
					return found;
				});
				if (name !== undefined) p.renameNode(d.id, target.id, name);
				if (comment !== undefined) p.setComment(d.id, target.id, comment ?? '');
				if (ids) p.setUniqueGroups(d.id, target.id, ids);
				return { id: target.id };
			})
	);

	const viewSql = z
		.string()
		.max(MAX_VIEW_SQL)
		.describe(
			'The PostgreSQL query, starting with SELECT or WITH, line breaks allowed, with the table names of get_mcd_sql (snake_case). No ";", SQL comment or "$" outside quotes. Name computed columns with AS: get_diagram reads the columns from it.'
		);
	const readsArgument = z
		.array(z.string())
		.max(100)
		.describe(
			'What the View reads: Entity, Association or other View ids or exact names, those whose tables its query names. get_mcd_sql warns when they disagree.'
		);
	/** Refuses a query the Project document would, before anything is written. */
	const requireViewSql = (sql: string) => {
		const problem = viewSqlProblem(cleanViewSql(sql));
		if (problem) throw new ToolError(ENGLISH_VIEW_PROBLEMS[problem]);
	};
	/** The ids of what a View reads, from ids or exact names; never the View itself. */
	const readIds = (p: ProjectDocument, diagramId: string, reads: string[], view?: string) => {
		const readable = nodesOf(p, diagramId).filter(
			(n) => READABLE_TYPES.includes(n.type) && n.id !== view
		);
		return reads.map((r) => pick(readable, r, 'Entity, Association or View').id);
	};

	tool(
		'add_view',
		'Adds a View to an MCD: a named PostgreSQL query over its tables, written in the script as CREATE VIEW (or CREATE MATERIALIZED VIEW) after the tables, drawn as a dashed box joined to what it reads. Placed next to the others.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			name: name(),
			sql: viewSql,
			materialized: z.boolean().optional().describe('CREATE MATERIALIZED VIEW; default false.'),
			comment: commentText.optional(),
			reads: readsArgument.optional()
		},
		({ project, diagram, name, sql, materialized, comment, reads = [] }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'mcd');
				requireViewSql(sql);
				const targets = readIds(p, d.id, reads);
				const { x, y } = freeSpot(nodesOf(p, d.id));
				const id = p.addView(d.id, x, y, name, sql);
				if (materialized) p.setViewMaterialized(d.id, id, true);
				if (comment) p.setComment(d.id, id, comment);
				if (targets.length > 0) p.setReads(d.id, id, targets);
				return { id };
			})
	);

	tool(
		'set_view',
		'Changes a View of an MCD: its name, query, materialized, Comment (null for none), and what it reads (the whole list, replacing it). Fields left out stay as they are.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			view: z.string().describe('View id or exact name.'),
			name: name().optional(),
			sql: viewSql.optional(),
			materialized: z.boolean().optional(),
			comment: commentText.nullable().optional(),
			reads: readsArgument.optional()
		},
		({ project, diagram, view, name, sql, materialized, comment, reads }) =>
			access.write(project, (p) => {
				if ([name, sql, materialized, comment, reads].every((v) => v === undefined)) {
					throw new ToolError('Give a name, sql, materialized, comment or reads.');
				}
				const d = pickDiagram(p, diagram, 'mcd');
				const target = pick(nodesOf(p, d.id, 'view'), view, 'view');
				if (sql !== undefined) requireViewSql(sql);
				const targets = reads && readIds(p, d.id, reads, target.id);
				if (name !== undefined) p.renameNode(d.id, target.id, name);
				if (sql !== undefined) p.setViewSql(d.id, target.id, sql);
				if (materialized !== undefined) p.setViewMaterialized(d.id, target.id, materialized);
				if (comment !== undefined) p.setComment(d.id, target.id, comment ?? '');
				if (targets) p.setReads(d.id, target.id, targets);
				return { id: target.id };
			})
	);

	const legInput = strict({ entity: z.string(), cardinality });
	tool(
		'add_association',
		'Adds an Association: give legs, two or more { entity, cardinality } (three or more make an N-ary Association, the same Entity may appear twice), or from and to for a binary one.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			name: name(),
			legs: z.array(legInput).min(2).max(20).optional(),
			from: legInput.optional(),
			to: legInput.optional(),
			attributes: z
				.array(strict(attributeInput.omit({ identifier: true }).shape))
				.max(100)
				.optional()
		},
		({ project, diagram, name, legs, from, to, attributes = [] }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'mcd');
				requireAttributes(attributes);
				if (legs && (from || to)) throw new ToolError('Give legs, or from and to, not both.');
				const wanted = legs ?? (from && to ? [from, to] : null);
				if (!wanted) throw new ToolError('Give legs (two or more), or from and to.');
				const entities = nodesOf(p, d.id, 'entity');
				const targets = wanted.map((leg) => pick(entities, leg.entity, 'entity'));
				const id = p.addAssociation(d.id, targets[0].id, targets[1].id, name);
				for (const target of targets.slice(2)) p.addLeg(d.id, id, target.id);
				// Each Leg takes the Cardinality given with its Entity; an Entity given twice
				// (reflexive) has alike Legs, so any of them will do.
				const unset = p.edges(d.id).filter((e) => e.source === id);
				wanted.forEach((leg, i) => {
					const made = unset.splice(
						unset.findIndex((e) => e.target === targets[i].id),
						1
					)[0];
					p.setCardinality(d.id, made.id, leg.cardinality);
				});
				addAttributes(p, d.id, id, attributes);
				return { id };
			})
	);

	tool(
		'add_leg',
		'Adds a Leg from an Association to an Entity: three Legs or more make an N-ary Association, which the MLD always turns into a table.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			association: z.string().describe('Association id or exact name.'),
			entity: z.string().describe('Entity id or exact name.'),
			cardinality: cardinality.optional().describe('Default 0,n.')
		},
		({ project, diagram, association, entity, cardinality: value }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'mcd');
				const target = pick(nodesOf(p, d.id, 'association'), association, 'association');
				const to = pick(nodesOf(p, d.id, 'entity'), entity, 'entity');
				const id = p.addLeg(d.id, target.id, to.id);
				if (value) p.setCardinality(d.id, id, value);
				return { id };
			})
	);

	tool(
		'add_cif',
		'Puts a CIF (functional integrity constraint) on an N-ary Association: the Entities on the determinant Legs fix the one on the determined Leg, which the MLD then leaves out of the key. Name each Leg by its Entity, or by its id when the Entity is on several.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			association: z.string().describe('Association id or exact name.'),
			determinants: z.array(z.string()).min(1).max(20),
			determined: z.string()
		},
		({ project, diagram, association, determinants, determined }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram, 'mcd');
				const target = pick(nodesOf(p, d.id, 'association'), association, 'association');
				const legs = p.edges(d.id).filter((e) => e.source === target.id);
				if (legs.length < 3) {
					throw new ToolError('A CIF goes on an Association with three Legs or more.');
				}
				const entities = nodesOf(p, d.id, 'entity');
				const legOf = (reference: string) => {
					const byId = legs.find((l) => l.id === reference);
					if (byId) return byId.id;
					const matching = legs.filter((l) =>
						entities.some((e) => e.id === l.target && (e.id === reference || e.name === reference))
					);
					if (matching.length === 0) {
						throw new ToolError(`"${reference}" is not linked by this Association.`);
					}
					if (matching.length > 1) {
						throw new ToolError(`"${reference}" is on several Legs: give a Leg id.`);
					}
					return matching[0].id;
				};
				const determinedLeg = legOf(determined);
				const determinantLegs = [...new Set(determinants.map(legOf))];
				if (determinantLegs.includes(determinedLeg)) {
					throw new ToolError('The determined Leg cannot also be a determinant.');
				}
				const id = p.addCif(d.id, target.id);
				p.setCifRole(d.id, id, determinedLeg, 'determined');
				for (const leg of determinantLegs) p.setCifRole(d.id, id, leg, 'determinant');
				for (const leg of legs) {
					if (leg.id !== determinedLeg && !determinantLegs.includes(leg.id)) {
						p.setCifRole(d.id, id, leg.id, 'none');
					}
				}
				return { id };
			})
	);

	tool(
		'set_inheritance',
		'Makes an Entity a child of a parent Entity (null: of none), sharing its Attributes and Identifier; foreign_key names the key its table references the parent by; one parent per Entity, no cycles.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			entity: z.string().describe('Child Entity id or exact name.'),
			parent: z.string().nullable().describe('Parent Entity id or exact name, or null.'),
			foreign_key: foreignKeyArgument
		},
		({ project, diagram, entity, parent, foreign_key: foreignKey }) =>
			access.write(project, (p) => {
				requireForeignKeyName(foreignKey);
				if (foreignKey && parent === null) {
					throw new ToolError('Without a parent there is no foreign key to name.');
				}
				const d = pickDiagram(p, diagram, 'mcd');
				const entities = nodesOf(p, d.id, 'entity');
				const child = pick(entities, entity, 'entity');
				const to = parent === null ? null : pick(entities, parent, 'entity');
				if (to && p.selfAndDescendants(d.id, child.id).has(to.id)) {
					throw new ToolError('An Entity cannot inherit from itself or a descendant.');
				}
				p.setParent(d.id, child.id, to?.id ?? null);
				const link = p.edges(d.id).find((e) => e.type === 'isa' && e.target === child.id);
				if (link && foreignKey !== undefined) p.setForeignKeyName(d.id, link.id, foreignKey);
				return { ok: true };
			})
	);

	tool(
		'set_inheritance_options',
		"Sets the Inheritance under a parent Entity: its constraint (none, X exclusion, T totality, XT partition) and how the MLD translates it (reference: child tables referencing the parent's; down: no parent table; up: one parent table with a type column).",
		{
			project: projectArgument,
			diagram: diagramArgument,
			parent: z.string().describe('Parent Entity id or exact name.'),
			constraint: z.enum(INHERITANCE_CONSTRAINTS).optional(),
			translation: z.enum(INHERITANCE_TRANSLATIONS).optional()
		},
		({ project, diagram, parent, constraint, translation }) =>
			access.write(project, (p) => {
				if (!constraint && !translation)
					throw new ToolError('Give a constraint, a translation or both.');
				const d = pickDiagram(p, diagram, 'mcd');
				const entity = pick(nodesOf(p, d.id, 'entity'), parent, 'entity');
				// The first by id, as the MLD reads it, should peers have made two.
				const inheritance = nodesOf(p, d.id, 'inheritance')
					.filter((n) => n.parent === entity.id)
					.sort((a, b) => a.id.localeCompare(b.id))[0];
				if (!inheritance) throw new ToolError(`"${entity.name}" has no child Entities.`);
				if (constraint) p.setInheritanceConstraint(d.id, inheritance.id, constraint);
				if (translation) p.setInheritanceTranslation(d.id, inheritance.id, translation);
				return { id: inheritance.id };
			})
	);

	tool(
		'set_cardinality',
		"Sets the Cardinality of an Association's Leg next to an Entity; for a reflexive Association, give the Leg's id. relative: true marks a 1,1 Leg of a binary Association as a relative identifier (the Entity is identified within the other one, whose key leads its table's key). foreign_key names the foreign key the Leg makes: on a binary Association the name on the Leg of max 1 goes first. Fields left out stay as they are.",
		{
			project: projectArgument,
			diagram: diagramArgument,
			association: z.string().describe('Association id or exact name.'),
			entity: z.string().describe('Entity id or exact name, or the Leg id.'),
			cardinality: cardinality.optional(),
			foreign_key: foreignKeyArgument,
			relative: z.boolean().optional().describe('Default: unchanged (false once not 1,1).')
		},
		({ project, diagram, association, entity, relative, ...fields }) =>
			access.write(project, (p) => {
				const { cardinality: given, foreign_key: foreignKey } = fields;
				requireChange({ cardinality: given, foreign_key: foreignKey, relative });
				requireForeignKeyName(foreignKey);
				const d = pickDiagram(p, diagram, 'mcd');
				const target = pick(nodesOf(p, d.id, 'association'), association, 'association');
				const legs = p.edges(d.id).filter((e): e is LegEdge => e.source === target.id);
				const byId = legs.find((l) => l.id === entity);
				const entityId = byId ? undefined : pick(nodesOf(p, d.id, 'entity'), entity, 'entity').id;
				const matching = byId ? [byId] : legs.filter((l) => l.target === entityId);
				if (matching.length === 0) {
					throw new ToolError(`"${entity}" is not linked by this Association.`);
				}
				if (matching.length !== 1) {
					throw new ToolError(
						`Give the Leg's id: ${legs.map((l) => `${l.id} (${l.cardinality})`).join(', ')}.`
					);
				}
				// Checked before writing anything, with the Cardinality it is about to get.
				const leg = matching[0];
				const value = given ?? leg.cardinality;
				const after = legs.map((l) => (l.id === leg.id ? { ...l, cardinality: value } : l));
				if (relative && !canBeRelative(after, leg.id)) {
					throw new ToolError(
						'A relative identifier goes on a 1,1 Leg of a binary Association between two Entities.'
					);
				}
				if (given) p.setCardinality(d.id, leg.id, given);
				if (foreignKey !== undefined) p.setForeignKeyName(d.id, leg.id, foreignKey);
				if (relative !== undefined) p.setRelative(d.id, leg.id, relative);
				return { id: leg.id };
			})
	);

	tool(
		'rename_element',
		'Renames a Diagram (without element) or one of its elements: Component, Zone, Entity, Association or View.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			element: z
				.string()
				.min(1)
				.optional()
				.describe('Element id or exact name; omit to rename the Diagram.'),
			name: name()
		},
		({ project, diagram, element, name }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram);
				if (!element) {
					p.renameDiagram(d.id, name);
					return { id: d.id };
				}
				// Only these have a name: a Note has text, an Area a label.
				const target = pick(
					nodesOf(p, d.id).filter((n) =>
						['component', 'zone', 'entity', 'association', 'view'].includes(n.type)
					),
					element,
					'element'
				);
				p.renameNode(d.id, target.id, name);
				return { id: target.id };
			})
	);

	tool(
		'layout_diagram',
		'Arranges a whole Diagram in layers from left to right along its Connections or Legs (an MCD may go from top to bottom). Call it after adding several elements, then check the result (get_diagram gives places and sizes, export_diagram with format png shows it) and fix what it got wrong with move_elements.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			direction: z
				.enum(['horizontal', 'vertical'])
				.optional()
				.describe(
					"Which way to lay out; vertical for an MCD only. Omitted: the Diagram's own (horizontal unless set otherwise in the app)."
				)
		},
		async ({ project, diagram, direction }) => {
			// The layout is asynchronous: compute it from a read, then write it only if the
			// Diagram did not change meanwhile; otherwise lay it out again.
			for (let attempt = 0; attempt < 3; attempt++) {
				const { id, kind, nodes, edges, own } = await access.read(project, (p) => {
					const d = pickDiagram(p, diagram);
					if (direction === 'vertical' && d.kind !== 'mcd') {
						throw new ToolError('Only an MCD can be laid out vertically.');
					}
					return {
						id: d.id,
						kind: d.kind,
						nodes: p.nodes(d.id),
						edges: p.edges(d.id),
						own: d.tidyDirection ?? ('horizontal' as const)
					};
				});
				const before = layoutFingerprint(nodes, edges, direction ?? own);
				const { positions, routes, zoneSizes } = await layoutDiagram(
					nodes,
					edges,
					estimatedSize,
					kind,
					direction ?? own
				);
				const written = await access.write(project, (p) => {
					const now = direction ?? p.diagram(id)?.tidyDirection ?? 'horizontal';
					if (layoutFingerprint(p.nodes(id), p.edges(id), now) !== before) return null;
					p.arrange(id, positions, routes, zoneSizes);
					return {
						arranged: positions.size,
						routed: routes.size,
						next: 'Check the layout (get_diagram: x, y, width, height of each element; export_diagram with format png: the image) and fix overlaps, detours or misplaced Notes with move_elements.'
					};
				});
				if (written) return written;
			}
			throw new ToolError('The Diagram keeps changing: try layout_diagram again.');
		}
	);

	const move = strict({
		element: z.string().describe('Element id or exact name.'),
		x: z.number().optional(),
		y: z.number().optional(),
		dx: z.number().optional().describe('Offset to the right, with dy.'),
		dy: z.number().optional().describe('Offset downwards, with dx.')
	}).refine(
		(m) => (m.x !== undefined || m.y !== undefined) !== (m.dx !== undefined || m.dy !== undefined),
		'Give x and y (a position) or dx and dy (an offset), not both.'
	);
	tool(
		'move_elements',
		"Moves elements of a Diagram (any kind: Components, Zones, Notes, Areas, Entities, Associations, Views, CIFs, Inheritances) to a position (x, y: the top-left corner) or by an offset (dx, dy), all in one step. A Zone takes along what it holds. The routes of the moved elements' Connections or Legs are dropped, as when dragging. Use it to fix a layout after layout_diagram: get_diagram gives every element's place and size.",
		{
			project: projectArgument,
			diagram: diagramArgument,
			moves: z.array(move).min(1).max(500)
		},
		({ project, diagram, moves }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram);
				const nodes = nodesOf(p, d.id);
				// Membership before anything moves, as when dragging.
				const parents = zoneParents(nodes, estimatedSize);
				const targets = new Map<string, { x: number; y: number }>();
				// Each moved Zone's offset: what it holds follows the innermost one moved.
				const offsets = new Map<string, { dx: number; dy: number }>();
				for (const m of moves) {
					const node = pick(nodes, m.element, 'element');
					if (targets.has(node.id)) {
						throw new ToolError(`"${m.element}" is moved twice: give it one move.`);
					}
					const to =
						m.dx !== undefined || m.dy !== undefined
							? { x: node.x + (m.dx ?? 0), y: node.y + (m.dy ?? 0) }
							: { x: m.x ?? node.x, y: m.y ?? node.y };
					targets.set(node.id, to);
					if (node.type === 'zone') {
						offsets.set(node.id, { dx: Math.round(to.x) - node.x, dy: Math.round(to.y) - node.y });
					}
				}
				const all = new Map(targets);
				for (const zone of offsets.keys()) {
					for (const id of zoneContent(parents, zone)) {
						// An element moved on its own goes where it was asked.
						if (all.has(id)) continue;
						let offset: { dx: number; dy: number } | undefined;
						for (let at = parents.get(id); at && !offset; at = parents.get(at)) {
							offset = offsets.get(at);
						}
						const inside = nodes.find((n) => n.id === id)!;
						all.set(id, { x: inside.x + offset!.dx, y: inside.y + offset!.dy });
					}
				}
				p.moveNodes(
					d.id,
					[...all].map(([id, at]) => ({ id, ...at }))
				);
				return {
					moved: [...all].map(([id, at]) => ({ id, x: Math.round(at.x), y: Math.round(at.y) }))
				};
			})
	);

	tool(
		'delete_elements',
		'Deletes elements of a Diagram (by id or exact name); their Connections, Legs or read links go with them. Deleting a Zone keeps what it holds.',
		{
			project: projectArgument,
			diagram: diagramArgument,
			elements: z.array(z.string()).min(1)
		},
		({ project, diagram, elements }) =>
			access.write(project, (p) => {
				const d = pickDiagram(p, diagram);
				const nodes = nodesOf(p, d.id);
				const edges = p.edges(d.id);
				const nodeIds: string[] = [];
				const edgeIds: string[] = [];
				for (const reference of elements) {
					const edge = edges.find((e) => e.id === reference);
					if (edge) edgeIds.push(edge.id);
					else nodeIds.push(pick(nodes, reference, 'element').id);
				}
				p.deleteElements(d.id, nodeIds, edgeIds);
				return { deleted: [...nodeIds, ...edgeIds] };
			})
	);
}
