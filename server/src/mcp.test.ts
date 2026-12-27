import { HocuspocusProvider } from '@hocuspocus/provider';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { DATA_TYPE_KINDS, dataType } from '@simple-modelisation/model/data-types.ts';
import { anyOverlap, estimatedSize } from '@simple-modelisation/model/layout.ts';
import { ProjectDocument } from '@simple-modelisation/model/project.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { dataTypeText, parseDataType } from './mcp-data-types.ts';
import { SLOT } from './mcp-write.ts';
import { SYNC_PATH } from './protocol.ts';
import { startSyncServer, type SyncServer, type SyncServerOptions } from './sync-server.ts';

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function setup(
	options: Pick<
		SyncServerOptions,
		'maxDocumentBytes' | 'maxMcpRequestsPerMinute' | 'trustProxy'
	> = {}
) {
	const dataDir = mkdtempSync(path.join(tmpdir(), 'mcp-test-'));
	cleanups.push(() => rmSync(dataDir, { recursive: true, force: true }));
	// On the address the tests connect to: a port free on every address may be another
	// program's on this one, which would then answer in the server's place.
	const server = await startSyncServer({
		port: 0,
		address: '127.0.0.1',
		dataDir,
		log: () => undefined,
		...options
	});
	cleanups.push(() => server.stop());
	const id = crypto.randomUUID();
	const browser = await share(server, id);
	const client = new Client({ name: 'test-agent', version: '1.0.0' });
	await client.connect(
		new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${server.port}/mcp`))
	);
	cleanups.push(() => client.close());
	return { server, id, link: `https://example.test/s/${id}`, browser, client };
}

/** A browser that shared a Project with one System design diagram and one MCD. */
async function share(server: SyncServer, id: string) {
	const doc = new Y.Doc();
	const project = new ProjectDocument(doc);
	project.rename('Shop');
	project.addDiagram('system', 'Architecture');
	project.addDiagram('mcd', 'Data');
	await new Promise<void>((resolve) => {
		const provider = new HocuspocusProvider({
			url: `ws://127.0.0.1:${server.port}${SYNC_PATH}`,
			name: id,
			document: doc,
			token: 'share',
			onSynced: () => resolve()
		});
		cleanups.push(() => provider.destroy());
	});
	return project;
}

/** Calls tools on one Diagram: `at` names the Project and the Diagram. */
const on =
	(client: Client, at: object) =>
	(tool: string, args: Record<string, unknown> = {}) =>
		call(client, tool, { ...at, ...args });

async function call(client: Client, name: string, args: Record<string, unknown>) {
	const result = (await client.callTool({ name, arguments: args })) as {
		isError?: boolean;
		content: { text: string }[];
	};
	const text = result.content[0].text;
	return result.isError ? { error: text } : JSON.parse(text);
}

describe('MCP endpoint', () => {
	it('says what the data of a Connection does, and changes its label and Flow', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_component', { type: 'service', name: 'platform' });
		await act('add_component', { type: 'database', name: 'material' });
		await act('add_component', { type: 'database', name: 'KDP' });
		await act('connect_components', { from: 'platform', to: 'material', flow: 'read-write' });
		const { id: kdp } = await act('connect_components', {
			from: 'platform',
			to: 'KDP',
			label: 'SQL'
		});
		await act('set_connection', { connection: kdp, label: 'nightly', flow: 'read' });
		const read = async () =>
			(await act('get_diagram')).connections.map(
				(c: { to: string; label: string; flow: string | null }) => [
					c.to,
					c.label ?? '',
					c.flow ?? null
				]
			);
		expect(await read()).toEqual([
			['material', '', 'read-write'],
			['KDP', 'nightly', 'read']
		]);
		await act('set_connection', { connection: kdp, label: '', flow: 'none' });
		expect((await read())[1]).toEqual(['KDP', '', null]);
		const { connections } = await act('get_diagram');
		const unknown = await act('set_connection', { connection: 'nope', flow: 'read' });
		expect(unknown.error).toBe(
			`No connection "nope". Known: ${connections[0].id} (platform → material), ${kdp} (platform → KDP).`
		);
		const empty = await act('set_connection', { connection: kdp });
		expect(empty.error).toBe(
			'Give a label, a flow, async, steps, shift_steps, a label_position, from, to, from_anchor or to_anchor.'
		);
	});

	it('marks a Connection asynchronous, at its creation or later, and no longer', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		await act('add_component', { type: 'service', name: 'API' });
		await act('add_component', { type: 'queue', name: 'Orders' });
		await act('add_component', { type: 'service', name: 'Printer' });
		await act('connect_components', { from: 'API', to: 'Orders', flow: 'write', async: true });
		const { id: reads } = await act('connect_components', { from: 'Printer', to: 'Orders' });
		const read = async () =>
			(await act('get_diagram')).connections.map((c: { flow: string | null; async: boolean }) => [
				c.flow ?? null,
				c.async ?? false
			]);
		expect(await read()).toEqual([
			['write', true],
			[null, false]
		]);
		await act('set_connection', { connection: reads, async: true });
		// Left out, it stays.
		await act('set_connection', { connection: reads, flow: 'read' });
		expect((await read())[1]).toEqual(['read', true]);
		await act('set_connection', { connection: reads, async: false });
		expect((await read())[1]).toEqual(['read', false]);
	});

	it('numbers the Steps of a journey, inserts one, and clears them', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		for (const name of ['Web', 'API', 'Bank'])
			await act('add_component', { type: 'service', name });
		const { id: pay } = await act('connect_components', { from: 'Web', to: 'API', steps: [3, 1] });
		await act('connect_components', { from: 'API', to: 'Bank', steps: [2] });
		const read = async () =>
			(await act('get_diagram')).connections.map((c: { steps?: number[] }) => c.steps ?? null);
		expect(await read()).toEqual([[1, 3], [2]]);

		await act('connect_components', { from: 'Bank', to: 'API', steps: [2], shift_steps: true });
		expect(await read()).toEqual([[1, 4], [3], [2]]);
		// Left out, they stay.
		await act('set_connection', { connection: pay, label: 'Pay' });
		expect((await read())[0]).toEqual([1, 4]);

		await act('set_connection', { connection: pay, steps: [99] });
		const full = await act('connect_components', {
			from: 'Bank',
			to: 'Web',
			steps: [2],
			shift_steps: true
		});
		expect(full.error).toBe('No room to shift the other steps: the last one is 99.');
		expect(await read()).toEqual([[99], [3], [2]]);

		await act('set_connection', { connection: pay, steps: [] });
		expect((await read())[0]).toBeNull();
		const none = await act('set_connection', { connection: pay, shift_steps: true });
		expect(none.error).toBe('shift_steps inserts steps: give steps too.');
	});

	it('reads a Shared Project from its Share link', async () => {
		const { client, link } = await setup();
		const project = await call(client, 'get_project', { project: link });
		expect(project).toMatchObject({
			name: 'Shop',
			diagrams: [
				{ name: 'Architecture', kind: 'system' },
				{ name: 'Data', kind: 'mcd' }
			]
		});
	});

	it("draws in a System design diagram, live in the browser's document", async () => {
		const { client, id, browser } = await setup();
		await call(client, 'add_component', {
			project: id,
			diagram: 'Architecture',
			type: 'service',
			name: 'API'
		});
		await call(client, 'add_component', {
			project: id,
			diagram: 'Architecture',
			type: 'database',
			name: 'DB',
			skin: 'postgresql'
		});
		await call(client, 'connect_components', {
			project: id,
			diagram: 'Architecture',
			from: 'API',
			to: 'DB',
			label: 'SQL'
		});
		const diagram = browser.diagrams()[0].id;
		await vi.waitFor(() => expect(browser.edges(diagram)).toHaveLength(1));
		expect(browser.nodes(diagram).map((n) => [n.name, n.skin])).toEqual([
			['API', null],
			['DB', 'postgresql']
		]);
		const [api, db] = browser.nodes(diagram);
		expect(api.x === db.x && api.y === db.y).toBe(false);
	});

	it('arranges a Diagram along its Connections', async () => {
		const { client, id, browser } = await setup();
		// No Client here: a Connection into a Client would rank it first.
		for (const [type, name] of [
			['service', 'Web'],
			['gateway', 'API'],
			['database', 'DB']
		]) {
			await call(client, 'add_component', { project: id, diagram: 'Architecture', type, name });
		}
		await call(client, 'connect_components', {
			project: id,
			diagram: 'Architecture',
			from: 'DB',
			to: 'API'
		});
		await call(client, 'connect_components', {
			project: id,
			diagram: 'Architecture',
			from: 'API',
			to: 'Web'
		});
		expect(
			await call(client, 'layout_diagram', { project: id, diagram: 'Architecture' })
		).toMatchObject({
			arranged: 3
		});
		const diagram = browser.diagrams()[0].id;
		const x = (name: string) => browser.nodes(diagram).find((n) => n.name === name)!.x;
		await vi.waitFor(() => expect(x('DB') < x('API') && x('API') < x('Web')).toBe(true));
		// No two Components overlap at the sizes the server assumed.
		expect(anyOverlap(browser.nodes(diagram).map((n) => ({ ...n, ...estimatedSize(n) })))).toBe(
			false
		);
	});

	it('groups Components in nested Zones, kept through a layout', async () => {
		const { client, id, browser } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_zone', { name: 'eu-west-1' });
		await act('add_zone', { name: 'VPC', zone: 'eu-west-1' });
		for (const [type, name, zone] of [
			['client', 'Browser', undefined],
			['service', 'API', 'VPC'],
			['database', 'DB', 'VPC'],
			['cache', 'Cache', 'eu-west-1']
		]) {
			await act('add_component', { type, name, zone });
		}
		await act('connect_components', { from: 'Browser', to: 'API' });
		await act('connect_components', { from: 'API', to: 'DB' });
		await act('connect_components', { from: 'API', to: 'Cache' });

		const zonesOf = async () => {
			const { zones, components } = await act('get_diagram');
			return Object.fromEntries(
				[...zones, ...components].map((e: { name: string; zone: { name: string } | null }) => [
					e.name,
					e.zone?.name ?? null
				])
			);
		};
		const expected = {
			'eu-west-1': null,
			VPC: 'eu-west-1',
			Browser: null,
			API: 'VPC',
			DB: 'VPC',
			Cache: 'eu-west-1'
		};
		expect(await zonesOf()).toEqual(expected);
		await act('layout_diagram');
		expect(await zonesOf()).toEqual(expected);

		// Moving a Zone takes its content along.
		const diagram = browser.diagrams()[0].id;
		await vi.waitFor(() => expect(browser.nodes(diagram)).toHaveLength(6));
		const before = browser.nodes(diagram).find((n) => n.name === 'DB')!;
		const vpc = browser.nodes(diagram).find((n) => n.name === 'VPC')!;
		await act('set_zone', { zone: 'VPC', name: 'VPC prod', x: vpc.x + 100, y: vpc.y });
		await vi.waitFor(() =>
			expect(browser.nodes(diagram).find((n) => n.name === 'DB')!.x).toBe(before.x + 100)
		);
		expect((await zonesOf()).DB).toBe('VPC prod');

		const refused = await act('connect_components', { from: 'API', to: 'VPC prod' });
		expect(refused.error).toMatch(/No component/);
	});

	it('grows a Zone without changing what any Zone holds', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_zone', { name: 'Region' });
		await act('add_zone', { name: 'Subnet', zone: 'Region' });
		await act('add_component', { type: 'cache', name: 'Cache', zone: 'Region' });
		await act('add_component', { type: 'client', name: 'Browser' });
		// Each one grows the Subnet, pushing the Cache beside it and the Browser beyond.
		for (const name of ['A', 'B', 'C', 'D', 'E', 'F']) {
			await act('add_component', { type: 'service', name, zone: 'Subnet' });
		}
		const { zones, components } = await act('get_diagram');
		const zoneOf = Object.fromEntries(
			[...zones, ...components].map((e: { name: string; zone: { name: string } | null }) => [
				e.name,
				e.zone?.name ?? null
			])
		);
		expect(zoneOf).toMatchObject({
			Subnet: 'Region',
			Cache: 'Region',
			Browser: null,
			A: 'Subnet',
			F: 'Subnet'
		});
	});

	it('gives Components the new Skins, only on the types that offer them', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_component', { type: 'gateway', name: 'Proxy', skin: 'caddy' });
		await act('add_component', { type: 'service', name: 'Finance' });
		await act('set_component', { component: 'Finance', skin: 'nextjs' });
		const refused = await act('set_component', { component: 'Finance', skin: 'tailscale' });
		expect(refused.error).toMatch(/No "tailscale" Skin/);
		const { components } = await act('get_diagram');
		expect(components.map((c: { name: string; skin: string }) => [c.name, c.skin])).toEqual([
			['Proxy', 'caddy'],
			['Finance', 'nextjs']
		]);
		// Runtimes are no longer Skins.
		const runtime = await act('set_component', { component: 'Finance', skin: 'bun' });
		expect(runtime.error).toMatch(/No "bun" Skin for a service\. "bun" is a service's runtime/);
	});

	it('writes Notes on both kinds of Diagram, beside an element or in a free spot', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_component', { type: 'service', name: 'platform' });
		const { id: note } = await act('add_note', {
			text: 'Syncs every night at 2 a.m.',
			near: 'platform'
		});
		await act('set_note', { note, color: 'pink' });
		const system = await act('get_diagram');
		expect(system.notes).toEqual([
			expect.objectContaining({
				id: note,
				text: 'Syncs every night at 2 a.m.',
				color: 'pink',
				width: 180
			})
		]);
		const unknown = await act('set_note', { note: 'nope', text: 'x' });
		expect(unknown.error).toBe(`No note "nope". Known: ${note}.`);
		const empty = await act('set_note', { note });
		expect(empty.error).toBe('Give a text, a color or a width.');
		await act('set_note', { note, width: 320 });
		expect((await act('get_diagram')).notes[0].width).toBe(320);
		const wide = await client.callTool({
			name: 'set_note',
			arguments: { ...at, note, width: 5000 }
		});
		expect(wide.isError).toBe(true);

		await call(client, 'add_diagram', { project: id, kind: 'mcd', name: 'Rules' });
		const added = await call(client, 'add_note', {
			project: id,
			diagram: 'Rules',
			text: 'GDPR: personal data'
		});
		expect(added.error).toBeUndefined();
		const mcd = await call(client, 'get_diagram', { project: id, diagram: 'Rules' });
		expect(mcd.notes).toEqual([
			expect.objectContaining({ text: 'GDPR: personal data', color: 'yellow' })
		]);
		const sql = await call(client, 'get_mcd_sql', { project: id, diagram: 'Rules' });
		expect(sql.warnings).toEqual([]);
	});

	it('draws Disks with their kind', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_component', { type: 'disk', name: 'SSD 2 To', disk_kind: 'ssd' });
		await act('add_component', { type: 'disk', name: 'USB 12 To' });
		await act('set_component', { component: 'USB 12 To', disk_kind: 'usb' });
		const misplaced = await act('add_component', {
			type: 'service',
			name: 'API',
			disk_kind: 'ssd'
		});
		expect(misplaced.error).toMatch(/Only a disk/);
		const skinned = await act('set_component', { component: 'SSD 2 To', skin: 's3' });
		expect(skinned.error).toBe('A disk takes no Skin.');
		await act('add_component', { type: 'service', name: 'API' });
		const notADisk = await act('set_component', { component: 'API', disk_kind: 'ssd' });
		expect(notADisk.error).toBe('Only a disk has a disk_kind.');
		const { components } = await act('get_diagram');
		expect(
			components.map((c: { name: string; type: string; disk_kind?: string }) => [
				c.name,
				c.type,
				c.disk_kind
			])
		).toEqual([
			['SSD 2 To', 'disk', 'ssd'],
			['USB 12 To', 'disk', 'usb'],
			['API', 'service', undefined]
		]);
	});

	it('says what sets a Job to work, and drops it with the type', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		await act('add_component', { type: 'job', name: 'Mailer', job_kind: 'worker' });
		await act('add_component', { type: 'job', name: 'Nightly' });
		await act('set_component', { component: 'Nightly', job_kind: 'cron' });
		const misplaced = await act('add_component', {
			type: 'service',
			name: 'API',
			job_kind: 'cron'
		});
		expect(misplaced.error).toBe('Only a job has a job_kind.');
		const kinds = async () =>
			(await act('get_diagram')).components.map((c: { name: string; job_kind?: string }) => [
				c.name,
				c.job_kind
			]);
		expect(await kinds()).toEqual([
			['Mailer', 'worker'],
			['Nightly', 'cron']
		]);
		await act('set_component', { component: 'Mailer', type: 'service' });
		await act('set_component', { component: 'Mailer', type: 'job' });
		expect((await kinds())[0]).toEqual(['Mailer', undefined]);
	});

	it("gives Components their Zone's Provider unless they have their own", async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_zone', { name: 'VPS', provider: 'ovhcloud' });
		await act('add_component', { type: 'gateway', name: 'Caddy', zone: 'VPS' });
		await act('add_component', { type: 'service', name: 'App', zone: 'VPS' });
		await act('set_component', { component: 'App', provider: 'scaleway' });
		const read = async () => {
			const { zones, components } = await act('get_diagram');
			return {
				zone: zones[0].provider,
				components: components.map(
					(c: {
						name: string;
						provider: string | null;
						provider_from: { name: string } | null;
					}) => [c.name, c.provider ?? null, c.provider_from?.name ?? null]
				)
			};
		};
		expect(await read()).toEqual({
			zone: 'ovhcloud',
			components: [
				['Caddy', 'ovhcloud', 'VPS'],
				['App', 'scaleway', null]
			]
		});
		await act('set_zone', { zone: 'VPS', provider: 'none' });
		expect((await read()).components[0]).toEqual(['Caddy', null, null]);
	});

	it('changes a Component in place: type, name, position, Zone', async () => {
		const { client, id, browser } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_zone', { name: 'Server' });
		await act('add_component', { type: 'service', name: 'API' });
		const { id: data } = await act('add_component', {
			type: 'storage',
			name: 'Data',
			skin: 'minio',
			hosting: 'bare-metal',
			provider: 'hetzner'
		});
		await act('connect_components', { from: 'API', to: 'Data', label: 'files' });

		await act('set_component', { component: 'Data', type: 'disk', name: 'SSD' });
		await act('set_component', { component: 'SSD', disk_kind: 'ssd' });
		const read = async () => {
			const diagram = await act('get_diagram');
			const ssd = diagram.components.find((c: { id: string }) => c.id === data);
			return { ssd, connections: diagram.connections };
		};
		const { ssd } = await read();
		expect(ssd).toMatchObject({
			name: 'SSD',
			type: 'disk',
			provider: 'hetzner',
			disk_kind: 'ssd'
		});
		for (const field of ['skin', 'hosting', 'zone']) expect(ssd).not.toHaveProperty(field);
		expect((await read()).connections).toMatchObject([{ from: 'API', to: 'SSD', label: 'files' }]);

		await act('set_component', { component: data, zone: 'Server' });
		expect((await read()).ssd.zone).toMatchObject({ name: 'Server' });
		// A much longer name widens the box: its Zone grows rather than lose it.
		await act('set_component', {
			component: data,
			name: 'SSD 2 To /mnt/data (photos, vidéos, Kiwix, cartes Europe)'
		});
		expect((await read()).ssd.zone).toMatchObject({ name: 'Server' });
		await act('set_component', { component: data, zone: 'none' });
		expect((await read()).ssd.zone).toBeUndefined();

		const both = await act('set_component', { component: data, x: 0, zone: 'Missing' });
		expect(both.error).toBe('Give a position or a zone, not both.');
		await act('set_component', { component: data, x: 2000, y: 40 });
		await act('set_component', { component: data, y: 90 });
		const diagram = browser.diagrams()[0].id;
		await vi.waitFor(() =>
			expect(browser.nodes(diagram).find((n) => n.id === data)).toMatchObject({ x: 2000, y: 90 })
		);
	});

	it('exports System design diagrams as plain SVG, MCDs left out with a note', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_component', { type: 'service', name: 'API' });
		await act('add_component', { type: 'database', name: 'DB', skin: 'postgresql' });
		await act('connect_components', { from: 'API', to: 'DB', label: 'SQL' });

		const one = await client.callTool({
			name: 'export_diagram',
			arguments: { ...at, inline: true }
		});
		const [note, image] = one.content as [
			{ text: string },
			{ resource: { mimeType: string; text: string } }
		];
		expect(note.text).toBe('Architecture drawn as SVG.');
		expect(image.resource.mimeType).toBe('image/svg+xml');
		expect(image.resource.text).toMatch(/^<svg xmlns/);
		expect(image.resource.text).toContain('>SQL</text>');
		expect(image.resource.text).not.toContain('foreignObject');

		const all = await client.callTool({
			name: 'export_diagram',
			arguments: { project: id, inline: true }
		});
		expect((all.content as { text?: string }[])[0].text).toBe(
			'Architecture drawn as SVG. Empty, not drawn: Data.'
		);
	});

	it('draws MCDs in the Notation asked for, ignoring it on System design diagrams', async () => {
		const { client, id } = await setup();
		await call(client, 'add_entity', {
			project: id,
			diagram: 'Data',
			name: 'Customer',
			attributes: [{ name: 'email', type: 'text(120)' }]
		});
		await call(client, 'add_component', {
			project: id,
			diagram: 'Architecture',
			type: 'service',
			name: 'API'
		});
		const images = async (args: Record<string, unknown>) => {
			const result = await client.callTool({
				name: 'export_diagram',
				arguments: { ...args, inline: true }
			});
			return (result.content as { resource?: { text: string } }[])
				.slice(1)
				.map((c) => c.resource!.text);
		};
		const [merise] = await images({ project: id, diagram: 'Data' });
		expect(merise).toContain('fill="#fdd77d"');
		const [uml] = await images({ project: id, diagram: 'Data', notation: 'uml' });
		expect(uml).not.toContain('fill="#fdd77d"');
		expect(uml).toContain('>email : Text(120)</text>');
		expect(merise).not.toContain('VARCHAR');
		const [typed] = await images({ project: id, diagram: 'Data', types: true });
		expect(typed).toContain('>VARCHAR(120)</text>');
		const both = await images({ project: id, notation: 'uml' });
		expect(both).toHaveLength(2);
		expect(both.some((svg) => svg.includes('>API</text>'))).toBe(true);
	});

	it('models N-ary Associations with legs and add_leg', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		for (const name of ['Teacher', 'Room', 'Slot', 'Subject']) {
			await act('add_entity', { name });
		}
		await act('add_association', {
			name: 'teaches',
			legs: [
				{ entity: 'Teacher', cardinality: '0,n' },
				{ entity: 'Room', cardinality: '1,n' },
				{ entity: 'Slot', cardinality: '0,n' }
			]
		});
		const { id: leg } = await act('add_leg', {
			association: 'teaches',
			entity: 'Subject',
			cardinality: '1,n'
		});
		const { associations } = await act('get_diagram');
		expect(associations[0].legs).toMatchObject([
			{ entity: 'Teacher', cardinality: '0,n' },
			{ entity: 'Room', cardinality: '1,n' },
			{ entity: 'Slot', cardinality: '0,n' },
			{ id: leg, entity: 'Subject', cardinality: '1,n' }
		]);
		const { mld } = await act('get_mcd_sql');
		expect(mld).toContain('teaches = (#teacher_id, #room_id, #slot_id, #subject_id);');

		expect(
			(await act('add_association', { name: 'x', legs: [{ entity: 'Room', cardinality: '0,n' }] }))
				.error
		).toMatch(/legs/);
		const both = await act('add_association', {
			name: 'x',
			legs: [
				{ entity: 'Room', cardinality: '0,n' },
				{ entity: 'Slot', cardinality: '0,n' }
			],
			from: { entity: 'Room', cardinality: '0,n' }
		});
		expect(both.error).toBe('Give legs, or from and to, not both.');
		expect((await act('add_association', { name: 'x' })).error).toBe(
			'Give legs (two or more), or from and to.'
		);
		expect((await act('add_leg', { association: 'Room', entity: 'Slot' })).error).toMatch(
			/No association "Room"/
		);
	});

	it('puts a CIF on an N-ary Association, by Entity names or Leg ids', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		for (const name of ['Teacher', 'Class', 'Subject']) {
			await act('add_entity', { name });
		}
		await act('add_association', {
			name: 'teaches',
			legs: ['Teacher', 'Class', 'Subject'].map((entity) => ({ entity, cardinality: '0,n' }))
		});
		const { id: cif } = await act('add_cif', {
			association: 'teaches',
			determinants: ['Class', 'Subject'],
			determined: 'Teacher'
		});
		const { cifs, associations } = await act('get_diagram');
		const legOf = (entity: string) =>
			associations[0].legs.find((l: { entity: string }) => l.entity === entity).id;
		expect(cifs).toEqual([
			expect.objectContaining({
				id: cif,
				association: 'teaches',
				determinants: [
					{ leg: legOf('Class'), entity: 'Class' },
					{ leg: legOf('Subject'), entity: 'Subject' }
				],
				determined: { leg: legOf('Teacher'), entity: 'Teacher' }
			})
		]);
		const { mld } = await act('get_mcd_sql');
		expect(mld).toContain('teaches = (#teacher_id, #class_id, #subject_id);');
		const { sql } = await act('get_mcd_sql');
		expect(sql).toContain('PRIMARY KEY (class_id, subject_id)');

		await act('delete_elements', { elements: [cif] });
		const byLegs = await act('add_cif', {
			association: 'teaches',
			determinants: [legOf('Teacher')],
			determined: legOf('Subject')
		});
		expect(byLegs.id).toBeTruthy();
		expect(
			(
				await act('add_cif', {
					association: 'teaches',
					determinants: ['Teacher'],
					determined: 'Teacher'
				})
			).error
		).toBe('The determined Leg cannot also be a determinant.');
		expect(
			(
				await act('add_cif', {
					association: 'teaches',
					determinants: ['Room'],
					determined: 'Class'
				})
			).error
		).toBe('"Room" is not linked by this Association.');
	});

	it('makes Inheritances and sets their constraint and translation', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		for (const name of ['Person', 'Student', 'Teacher']) {
			await act('add_entity', { name });
		}
		await act('set_inheritance', { entity: 'Student', parent: 'Person' });
		await act('set_inheritance', { entity: 'Teacher', parent: 'Person' });
		await act('set_inheritance_options', { parent: 'Person', constraint: 'XT', translation: 'up' });
		const { inheritances } = await act('get_diagram');
		expect(inheritances).toEqual([
			expect.objectContaining({
				id: expect.any(String),
				parent: 'Person',
				children: ['Student', 'Teacher'],
				constraint: 'XT',
				translation: 'up'
			})
		]);
		await act('set_inheritance', { entity: 'Teacher', parent: null });
		expect((await act('get_diagram')).inheritances[0].children).toEqual(['Student']);
		expect((await act('set_inheritance', { entity: 'Person', parent: 'Student' })).error).toBe(
			'An Entity cannot inherit from itself or a descendant.'
		);
		expect(
			(await act('set_inheritance_options', { parent: 'Teacher', constraint: 'X' })).error
		).toBe('"Teacher" has no child Entities.');
		expect((await act('set_inheritance_options', { parent: 'Person' })).error).toBe(
			'Give a constraint, a translation or both.'
		);
	});

	it('marks a relative identifier with set_cardinality', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		await act('add_entity', { name: 'Order' });
		await act('add_entity', {
			name: 'Line',
			attributes: [{ name: 'number', type: 'integer', identifier: true }]
		});
		await act('add_association', {
			name: 'of',
			from: { entity: 'Line', cardinality: '0,n' },
			to: { entity: 'Order', cardinality: '0,n' }
		});
		const wrong = await act('set_cardinality', {
			association: 'of',
			entity: 'Line',
			cardinality: '0,1',
			relative: true
		});
		expect(wrong.error).toBe(
			'A relative identifier goes on a 1,1 Leg of a binary Association between two Entities.'
		);
		await act('set_cardinality', {
			association: 'of',
			entity: 'Line',
			cardinality: '1,1',
			relative: true
		});
		const { associations } = await act('get_diagram');
		expect(associations[0].legs).toMatchObject([
			{ entity: 'Line', cardinality: '1,1', relative: true },
			{ entity: 'Order', cardinality: '0,n' }
		]);
		expect(associations[0].legs[1]).not.toHaveProperty('relative');
		const { mld } = await act('get_mcd_sql');
		expect(mld).toContain('line = (#order_id, number INTEGER);');
	});

	it('explains ambiguous names, unknown names and wrong links', async () => {
		const { client, id } = await setup();
		await call(client, 'add_entity', { project: id, diagram: 'Data', name: 'Tag' });
		await call(client, 'add_entity', { project: id, diagram: 'Data', name: 'Tag' });
		const ambiguous = await call(client, 'rename_element', {
			project: id,
			diagram: 'Data',
			element: 'Tag',
			name: 'Label'
		});
		expect(ambiguous.error).toMatch(/Several elements are named "Tag": .+, .+\. Use an id\./);
		expect((await call(client, 'get_diagram', { project: id, diagram: 'Nope' })).error).toMatch(
			/No diagram "Nope"\. Known: Architecture \(.+\), Data \(.+\)\./
		);
		expect((await call(client, 'get_project', { project: crypto.randomUUID() })).error).toBe(
			'No Shared Project has this link.'
		);
		expect((await call(client, 'get_project', { project: 'shop' })).error).toBe(
			'Not a Share link or Project id.'
		);
	});
});

describe('MCP guards', () => {
	it('stops an agent from growing a Project past the size limit', async () => {
		const { client, id } = await setup({ maxDocumentBytes: 3000 });
		let answer: { error?: string } = {};
		for (let i = 0; i < 40 && !answer.error; i++) {
			answer = await call(client, 'add_entity', {
				project: id,
				diagram: 'Data',
				name: `Entity ${i} ${'x'.repeat(150)}`
			});
		}
		expect(answer.error).toBe('This Shared Project is full: it takes no more changes.');
	});

	it('refuses an Identifier on an Association and an Entity the Association does not link', async () => {
		const { client, id } = await setup();
		for (const name of ['Customer', 'Order', 'Product']) {
			await call(client, 'add_entity', { project: id, diagram: 'Data', name });
		}
		await call(client, 'add_association', {
			project: id,
			diagram: 'Data',
			name: 'places',
			from: { entity: 'Order', cardinality: '1,1' },
			to: { entity: 'Customer', cardinality: '0,n' }
		});
		const identifier = await call(client, 'add_attribute', {
			project: id,
			diagram: 'Data',
			element: 'places',
			attribute: { name: 'at', identifier: true }
		});
		expect(identifier.error).toBe('Only an Entity has an Identifier.');
		const unrelated = await call(client, 'set_cardinality', {
			project: id,
			diagram: 'Data',
			association: 'places',
			entity: 'Product',
			cardinality: '0,1'
		});
		expect(unrelated.error).toBe('"Product" is not linked by this Association.');
	});
});

describe('MCP helpers', () => {
	it('reads Data types written as text', () => {
		expect(parseDataType('decimal(12,3)')).toEqual({ kind: 'decimal', precision: 12, scale: 3 });
		expect(parseDataType('Text(80)')).toEqual({ kind: 'varchar', length: 80 });
		expect(parseDataType('auto-increment')).toEqual({ kind: 'serial' });
		expect(parseDataType('varchar')).toEqual({ kind: 'varchar', length: 255 });
		expect(parseDataType('numeric(8)')).toEqual({ kind: 'decimal', precision: 8, scale: 0 });
		for (const text of ['json', 'JSONB']) expect(parseDataType(text)).toEqual({ kind: 'json' });
		for (const text of ['blob', 'bytea', 'Binary'])
			expect(parseDataType(text)).toEqual({ kind: 'blob' });
		for (const [text, kind] of [
			['int', 'integer'],
			['INT8', 'bigint'],
			['bool', 'boolean'],
			['string', 'text']
		]) {
			expect(parseDataType(text)).toEqual({ kind });
		}
		// A size where there is none to give is not forgotten in silence.
		for (const text of ['money', 'float', 'integer(5)', 'text(1,2)', 'constructor', '']) {
			expect(() => parseDataType(text)).toThrow(
				`Unknown Data type "${text}". Use integer, bigint, decimal(p,s), text, `
			);
		}
	});

	it('writes every Data type as it reads it', () => {
		for (const kind of DATA_TYPE_KINDS) {
			const type = dataType(kind);
			expect(parseDataType(dataTypeText(type))).toEqual(type);
		}
		expect(dataTypeText({ kind: 'decimal', precision: 8, scale: 0 })).toBe('decimal(8,0)');
		expect(dataTypeText({ kind: 'varchar', length: 120 })).toBe('text(120)');
	});
});

describe('MCP move_elements', () => {
	it('gives each element its place and size, and moves elements by position or offset in one step', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		await act('add_component', { type: 'service', name: 'API' });
		await act('add_component', { type: 'database', name: 'DB' });
		const before = await act('get_diagram');
		const api = before.components.find((c: { name: string }) => c.name === 'API');
		expect(api).toMatchObject({
			x: 0,
			y: 0,
			width: expect.any(Number),
			height: expect.any(Number)
		});

		const moved = await act('move_elements', {
			moves: [
				{ element: 'API', x: 40, y: 300 },
				{ element: 'DB', dx: -100, dy: 20 }
			]
		});
		expect(moved.moved).toHaveLength(2);
		const after = await act('get_diagram');
		const place = (name: string) => {
			const c = after.components.find((c: { name: string }) => c.name === name);
			return { x: c.x, y: c.y };
		};
		expect(place('API')).toEqual({ x: 40, y: 300 });
		const db = before.components.find((c: { name: string }) => c.name === 'DB');
		expect(place('DB')).toEqual({ x: db.x - 100, y: db.y + 20 });
	});

	it('moves what a nested Zone holds with it, whatever the order of the moves', async () => {
		for (const reversed of [false, true]) {
			const { client, id } = await setup();
			const at = { project: id, diagram: 'Architecture' };
			const act = on(client, at);
			await act('add_zone', { name: 'Cloud' });
			await act('set_zone', { zone: 'Cloud', x: 0, y: 0, width: 800, height: 600 });
			await act('add_zone', { name: 'VPC', zone: 'Cloud' });
			await act('set_zone', { zone: 'VPC', x: 40, y: 60, width: 400, height: 300 });
			await act('add_component', { type: 'service', name: 'API', zone: 'VPC' });
			const before = await act('get_diagram');
			const api = before.components[0];
			const vpc = before.zones.find((z: { name: string }) => z.name === 'VPC');
			const moves = [
				{ element: 'VPC', x: 2000, y: 60 },
				{ element: 'Cloud', dx: 100, dy: 0 }
			];
			await act('move_elements', { moves: reversed ? moves.reverse() : moves });
			const after = (await act('get_diagram')).components[0];
			// API follows VPC, the innermost Zone moved, not Cloud's offset.
			expect(after).toMatchObject({ x: api.x + 2000 - vpc.x, y: api.y + 60 - vpc.y });
		}
	});
});

describe('MCP layout_diagram direction', () => {
	it('lays an MCD out vertically when asked, and refuses it on a System design diagram', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		await act('add_entity', { name: 'Customer' });
		await act('add_entity', { name: 'Order' });
		await act('add_association', {
			name: 'places',
			from: { entity: 'Customer', cardinality: '0,n' },
			to: { entity: 'Order', cardinality: '1,1' }
		});
		const laid = await act('layout_diagram', { direction: 'vertical' });
		expect(laid.next).toMatch(/move_elements/);
		const { entities, associations } = await act('get_diagram');
		const ys = entities.map((e: { y: number }) => e.y).sort((a: number, b: number) => a - b);
		expect(ys[0] < associations[0].y && associations[0].y < ys[1]).toBe(true);

		const refused = await call(client, 'layout_diagram', {
			project: id,
			diagram: 'Architecture',
			direction: 'vertical'
		});
		expect(refused.error).toBe('Only an MCD can be laid out vertically.');
	});
});

/** The Attributes of an element of a Participant's Diagram, by name. */
function attributesOf(browser: ProjectDocument, diagram: string, element: string) {
	const diagramId = browser.diagrams().find((d) => d.name === diagram)!.id;
	const node = browser.nodes(diagramId).find((n) => n.name === element);
	return (node?.attributes ?? []) as {
		id: string;
		name: string;
		identifier: boolean;
		optional: boolean;
		type: { kind: string };
	}[];
}

describe('MCP set_attribute and remove_attribute', () => {
	it('changes each field of an Attribute, by id or by name', async () => {
		const { client, id, browser } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		await act('add_entity', {
			name: 'Customer',
			attributes: [
				{ name: 'id', type: 'integer', identifier: true },
				{ name: 'email' },
				{ name: 'phone' }
			]
		});
		await vi.waitFor(() => expect(attributesOf(browser, 'Data', 'Customer')).toHaveLength(3));
		const email = attributesOf(browser, 'Data', 'Customer')[1];

		const set = await act('set_attribute', {
			element: 'Customer',
			attribute: email.id,
			name: 'mail',
			type: 'text(120)',
			optional: true,
			position: 99
		});
		expect(set).toEqual({ id: email.id });
		await vi.waitFor(() =>
			expect(attributesOf(browser, 'Data', 'Customer').at(-1)).toMatchObject({
				name: 'mail',
				type: { kind: 'varchar' },
				optional: true,
				identifier: false
			})
		);

		// By name: the Identifier clears NULL, and position 1 comes first.
		await act('set_attribute', {
			element: 'Customer',
			attribute: 'mail',
			identifier: true,
			position: 1
		});
		await vi.waitFor(() =>
			expect(attributesOf(browser, 'Data', 'Customer')[0]).toMatchObject({
				name: 'mail',
				identifier: true,
				optional: false
			})
		);
		await act('set_attribute', {
			element: 'Customer',
			attribute: 'mail',
			identifier: false,
			position: -5
		});
		await vi.waitFor(() =>
			expect(attributesOf(browser, 'Data', 'Customer')[0]).toMatchObject({
				name: 'mail',
				identifier: false
			})
		);
		expect(attributesOf(browser, 'Data', 'Customer').map((a) => a.name)).toEqual([
			'mail',
			'id',
			'phone'
		]);

		const removed = await act('remove_attribute', { element: 'Customer', attribute: 'phone' });
		expect(removed.deleted).toBeTypeOf('string');
		await vi.waitFor(() =>
			expect(attributesOf(browser, 'Data', 'Customer').map((a) => a.name)).toEqual(['mail', 'id'])
		);
	});

	it('refuses an Identifier on an Association, an unknown element, Attribute or Data type', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		await act('add_entity', { name: 'Customer' });
		await act('add_entity', { name: 'Order' });
		await act('add_association', {
			name: 'places',
			from: { entity: 'Order', cardinality: '1,1' },
			to: { entity: 'Customer', cardinality: '0,n' }
		});
		await act('add_attribute', { element: 'places', attribute: { name: 'at' } });

		const identifier = await act('set_attribute', {
			element: 'places',
			attribute: 'at',
			identifier: true
		});
		expect(identifier.error).toBe('Only an Entity has an Identifier.');
		const element = await act('set_attribute', { element: 'Invoice', attribute: 'id', name: 'x' });
		expect(element.error).toMatch(/^No element "Invoice"\. Known: /);
		const attribute = await act('remove_attribute', { element: 'Customer', attribute: 'email' });
		expect(attribute.error).toMatch(/^No attribute "email"\. Known: id \(/);
		const type = await act('set_attribute', {
			element: 'Customer',
			attribute: 'id',
			type: 'money'
		});
		expect(type.error).toMatch(/^Unknown Data type "money"\. Use integer, /);
		const nullIdentifier = await act('set_attribute', {
			element: 'Customer',
			attribute: 'id',
			optional: true
		});
		expect(nullIdentifier.error).toBe('An Identifier never accepts NULL.');
		await act('add_attribute', { element: 'Customer', attribute: { name: 'n' } });
		const nullSerial = await act('set_attribute', {
			element: 'Customer',
			attribute: 'n',
			type: 'serial',
			optional: true
		});
		expect(nullSerial.error).toBe('An auto-increment (serial) Attribute never accepts NULL.');
		const architecture = await call(client, 'set_attribute', {
			project: id,
			diagram: 'Architecture',
			element: 'Customer',
			attribute: 'id',
			name: 'x'
		});
		expect(architecture.error).toBe('"Architecture" is not an MCD.');
	});
});

describe('MCP delete_diagram and export_project', () => {
	it('deletes a Diagram, and refuses an unknown one', async () => {
		const { client, id, browser } = await setup();
		const deleted = await call(client, 'delete_diagram', { project: id, diagram: 'Architecture' });
		expect(deleted.deleted).toBeTypeOf('string');
		await vi.waitFor(() => expect(browser.diagrams().map((d) => d.name)).toEqual(['Data']));
		const unknown = await call(client, 'delete_diagram', { project: id, diagram: 'Architecture' });
		expect(unknown.error).toMatch(/^No diagram "Architecture"\./);
	});

	it("gives the Project as the app's JSON file, which imports back", async () => {
		const { client, id, browser } = await setup();
		await call(client, 'add_entity', { project: id, diagram: 'Data', name: 'Customer' });
		await vi.waitFor(() => expect(browser.nodes(browser.diagrams()[1].id)).toHaveLength(1));
		const file = await call(client, 'export_project', { project: id });
		expect(file).toEqual(browser.toFile());
		const imported = ProjectDocument.fromFile(file);
		expect(imported.name()).toBe('Shop');
		expect(imported.diagrams().map((d) => d.name)).toEqual(['Architecture', 'Data']);
	});
});

describe('MCP batch', () => {
	it('builds an MCD in one call, later operations using ids from earlier ones', async () => {
		const { client, id, browser } = await setup();
		let updates = 0;
		browser.subscribe(() => updates++);
		const result = await call(client, 'batch', {
			project: id,
			operations: [
				{ tool: 'add_diagram', args: { kind: 'mcd', name: 'Shop data' } },
				{ tool: 'add_entity', args: { diagram: { $ref: 1 }, name: 'Customer' } },
				{ tool: 'add_entity', args: { diagram: { $ref: 1 }, name: 'Order' } },
				{
					tool: 'add_association',
					args: {
						diagram: { $ref: 1 },
						name: 'places',
						from: { entity: { $ref: 3 }, cardinality: '1,1' },
						to: { entity: { $ref: 2 }, cardinality: '0,n' }
					}
				},
				{
					tool: 'set_attribute',
					args: { diagram: { $ref: 1 }, element: { $ref: 2 }, attribute: 'id', name: 'number' }
				}
			]
		});
		expect(result.results).toHaveLength(5);
		expect(result.results[0].id).toBeTypeOf('string');
		await vi.waitFor(() =>
			expect(attributesOf(browser, 'Shop data', 'Customer')[0]?.name).toBe('number')
		);
		const diagram = browser.diagrams().find((d) => d.name === 'Shop data')!;
		expect(browser.nodes(diagram.id)).toHaveLength(3);
		expect(browser.edges(diagram.id)).toHaveLength(2);
		// One change for the whole batch.
		expect(updates).toBe(1);
	});

	it('applies nothing when an operation fails, naming it', async () => {
		const { client, id, browser } = await setup();
		const before = JSON.stringify(browser.toFile());
		const failed = await call(client, 'batch', {
			project: id,
			operations: [
				{ tool: 'add_entity', args: { diagram: 'Data', name: 'Customer' } },
				{ tool: 'add_entity', args: { diagram: 'Nowhere', name: 'Order' } }
			]
		});
		expect(failed.error).toMatch(/^Operation 2 \(add_entity\): No diagram "Nowhere"\./);
		const invalid = await call(client, 'batch', {
			project: id,
			operations: [{ tool: 'add_entity', args: { diagram: 'Data' } }]
		});
		expect(invalid.error).toMatch(/^Operation 1 \(add_entity\): .*name/s);
		// A later write still lands, so the server was not waiting on the failed ones.
		await call(client, 'rename_element', { project: id, diagram: 'Data', name: 'Data 2' });
		await vi.waitFor(() => expect(browser.diagrams()[1].name).toBe('Data 2'));
		const after = JSON.parse(before);
		after.diagrams[1].name = 'Data 2';
		expect(browser.toFile()).toEqual(after);
	});

	it('refuses a $N that names no earlier operation or no id, a batch inside a batch and read tools', async () => {
		const { client, id } = await setup();
		const forward = await call(client, 'batch', {
			project: id,
			operations: [
				{ tool: 'add_entity', args: { diagram: 'Data', name: { $ref: 2 } } },
				{ tool: 'add_entity', args: { diagram: 'Data', name: 'Order' } }
			]
		});
		expect(forward.error).toBe(
			'Operation 1 (add_entity): { "$ref": 2 } names no earlier operation: there is none before the first.\nNothing of this batch was applied.'
		);
		const noId = await call(client, 'batch', {
			project: id,
			operations: [
				{ tool: 'add_entity', args: { diagram: 'Data', name: 'Customer' } },
				{ tool: 'delete_elements', args: { diagram: 'Data', elements: [{ $ref: 1 }] } },
				{ tool: 'add_entity', args: { diagram: 'Data', name: { $ref: 2 } } }
			]
		});
		expect(noId.error).toBe(
			'Operation 3 (add_entity): Operation 2 returned no id to refer to.\nNothing of this batch was applied, what its earlier operations added included.'
		);
		for (const tool of ['batch', 'get_diagram', 'export_project']) {
			const refused = await call(client, 'batch', {
				project: id,
				operations: [{ tool, args: {} }]
			});
			expect(refused.error).toMatch(/Invalid|invalid/);
		}
	});

	it('keeps text that looks like a reference, and refuses a batch that would make the Project too big', async () => {
		const { client, id, browser } = await setup({ maxDocumentBytes: 20_000 });
		await call(client, 'batch', {
			project: id,
			operations: [{ tool: 'add_note', args: { diagram: 'Data', text: '$1' } }]
		});
		const data = browser.diagrams()[1].id;
		await vi.waitFor(() => expect(browser.nodes(data)[0]?.text).toBe('$1'));

		const big = await call(client, 'batch', {
			project: id,
			operations: Array.from({ length: 50 }, (_, i) => ({
				tool: 'add_note',
				args: { diagram: 'Data', text: `${i} ${'x'.repeat(1000)}` }
			}))
		});
		expect(big.error).toMatch(/Project too big: none was applied\.$/);
		await call(client, 'rename_element', { project: id, diagram: 'Data', name: 'Data 2' });
		await vi.waitFor(() => expect(browser.diagrams()[1].name).toBe('Data 2'));
		expect(browser.nodes(data)).toHaveLength(1);
	});
});

describe('MCP constraints', () => {
	it('sets, reads back and clears UNIQUE, CHECK, Comments and foreign key names', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		await act('add_entity', {
			name: 'Product',
			attributes: [
				{ name: 'id', type: 'serial', identifier: true },
				{ name: 'sku', unique: true, comment: 'The code' },
				{ name: 'price', type: 'decimal(10,2)', check: 'price >= 0' }
			]
		});
		await act('add_entity', { name: 'Book' });
		await act('add_association', {
			name: 'shelved',
			from: { entity: 'Product', cardinality: '1,1' },
			to: { entity: 'Book', cardinality: '0,n' }
		});
		await act('set_entity', {
			element: 'Product',
			comment: 'What we sell',
			unique_groups: [['sku', 'price']]
		});
		await act('set_entity', { element: 'shelved', comment: 'Where' });
		await act('set_cardinality', {
			association: 'shelved',
			entity: 'Product',
			foreign_key: 'fk_shelf'
		});
		const { sql } = await act('get_mcd_sql');
		expect(sql).toContain('price NUMERIC(10,2) NOT NULL CHECK (price >= 0)');
		expect(sql).toContain('UNIQUE (sku),\n   UNIQUE (sku, price)');
		expect(sql).toContain('CONSTRAINT fk_shelf FOREIGN KEY (book_id)');
		expect(sql).toContain("COMMENT ON TABLE product IS 'What we sell';");
		expect(sql).toContain("COMMENT ON COLUMN product.sku IS 'The code';");
		expect(sql).toContain("COMMENT ON CONSTRAINT fk_shelf ON product IS 'Where';");

		const read = await act('get_diagram');
		expect(read.entities[0]).toMatchObject({
			comment: 'What we sell',
			unique_groups: [[{ name: 'sku' }, { name: 'price' }]]
		});
		expect(read.entities[0].attributes[1]).toMatchObject({ unique: true, comment: 'The code' });
		expect(read.associations[0]).toMatchObject({ comment: 'Where' });
		expect(read.associations[0].legs[0]).toMatchObject({
			cardinality: '1,1',
			foreign_key: 'fk_shelf'
		});

		await call(client, 'batch', {
			project: id,
			operations: [
				{
					tool: 'set_attribute',
					args: {
						diagram: 'Data',
						element: 'Product',
						attribute: 'sku',
						unique: false,
						comment: null
					}
				},
				{
					tool: 'set_attribute',
					args: { diagram: 'Data', element: 'Product', attribute: 'price', check: null }
				},
				{
					tool: 'set_entity',
					args: { diagram: 'Data', element: 'Product', comment: null, unique_groups: [] }
				},
				{ tool: 'set_entity', args: { diagram: 'Data', element: 'shelved', comment: null } },
				{
					tool: 'set_cardinality',
					args: { diagram: 'Data', association: 'shelved', entity: 'Product', foreign_key: null }
				}
			]
		});
		const cleared = (await act('get_mcd_sql')).sql;
		expect(cleared).not.toMatch(/UNIQUE|CHECK|COMMENT|fk_shelf/);
		expect(cleared).toContain('CONSTRAINT fk_product_book_id');

		await act('set_inheritance', {
			entity: 'Book',
			parent: 'Product',
			foreign_key: 'fk_is_product'
		});
		expect((await act('get_diagram')).inheritances[0].foreign_keys).toMatchObject([
			{ child: { name: 'Book' }, name: 'fk_is_product' }
		]);
	});

	it('refuses bad values and writes nothing of the call', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		const bad = 'a > 0); DROP TABLE x; --';
		const entity = await act('add_entity', {
			name: 'Bad',
			attributes: [{ name: 'a', check: bad }]
		});
		expect(entity.error).toBe('A Check needs its parentheses balanced.');
		await act('add_entity', { name: 'Product', attributes: [{ name: 'a' }] });
		await act('add_entity', { name: 'Other' });
		const set = await act('set_attribute', {
			element: 'Product',
			attribute: 'a',
			name: 'b',
			check: bad
		});
		expect(set.error).toBe('A Check needs its parentheses balanced.');
		const group = await act('set_entity', {
			element: 'Product',
			comment: 'x',
			unique_groups: [['a', 'a']]
		});
		expect(group.error).toBe('A Unique group is of two Attributes or more.');
		const long = await act('set_attribute', {
			element: 'Product',
			attribute: 'a',
			check: `x${' '.repeat(500_000)}x`
		}).catch((error: Error) => ({ error: error.message }));
		expect(long.error).toMatch(/500|too_big|Too big/);
		const key = await act('set_inheritance', {
			entity: 'Other',
			parent: 'Product',
			foreign_key: 'a b'
		});
		expect(key.error).toMatch(/^A foreign key name is/);
		const read = await act('get_diagram');
		expect(read.entities.map((e: { name: string }) => e.name)).toEqual(['Product', 'Other']);
		expect(read.entities[0]).not.toHaveProperty('comment');
		expect(read.entities[0].attributes.map((a: { name: string }) => a.name)).toContain('a');
		expect(read.inheritances).toEqual([]);
	});
});

describe('MCP duplicate_diagram', () => {
	it('copies a Diagram, alone and in a batch, as one change', async () => {
		const { client, id, browser } = await setup();
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		await act('add_entity', { name: 'Customer' });
		await vi.waitFor(() => expect(browser.nodes(browser.diagrams()[1].id)).toHaveLength(1));
		let updates = 0;
		browser.subscribe(() => updates++);
		const copy = await act('duplicate_diagram');
		expect(copy.name).toBe('Data copy');
		await vi.waitFor(() => expect(browser.nodes(copy.id)).toHaveLength(1));
		expect(updates).toBe(1);
		const batch = await call(client, 'batch', {
			project: id,
			operations: [
				{ tool: 'duplicate_diagram', args: { diagram: 'Data', name: 'Variant' } },
				{ tool: 'add_entity', args: { diagram: { $ref: 1 }, name: 'Order' } }
			]
		});
		const variant = await call(client, 'get_diagram', {
			project: id,
			diagram: batch.results[0].id
		});
		expect(variant.entities.map((e: { name: string }) => e.name)).toEqual(['Customer', 'Order']);
		expect((await act('get_diagram')).entities).toHaveLength(1);
		const unknown = await call(client, 'duplicate_diagram', { project: id, diagram: 'Nope' });
		expect(unknown.error).toMatch(/^No diagram "Nope"/);
	});

	it('refuses a copy past the size limit, and stops a batch of them early', async () => {
		const { client, id, browser } = await setup({ maxDocumentBytes: 20_000 });
		const at = { project: id, diagram: 'Data' };
		const act = on(client, at);
		for (let i = 0; i < 6; i++) {
			await act('add_note', { text: `${i} ${'x'.repeat(1900)}` });
		}
		const first = (await act('get_diagram')).notes[0].id;
		const tooBig = 'These changes would make the Shared Project too big: none was applied.';
		expect((await act('duplicate_diagram')).error).toBe(tooBig);
		const batch = await call(client, 'batch', {
			project: id,
			operations: Array.from({ length: 200 }, () => ({
				tool: 'duplicate_diagram',
				args: { diagram: 'Data' }
			}))
		});
		expect(batch.error).toBe(`Operation 2 (duplicate_diagram): ${tooBig}`);
		// Much written, little kept: edits replacing one another are not a big Project.
		const kept = await call(client, 'batch', {
			project: id,
			operations: Array.from({ length: 30 }, (_, i) => ({
				tool: 'set_note',
				args: { diagram: 'Data', note: first, text: `${i} ${'y'.repeat(1900)}` }
			}))
		});
		expect(kept.error).toBeUndefined();
		expect(kept.results).toHaveLength(30);
		expect(browser.diagrams()).toHaveLength(2);
	});
});

describe('MCP set_component', () => {
	const at = (id: string) => ({ project: id, diagram: 'Architecture' });
	const read = async (client: Client, id: string, name: string) =>
		(await call(client, 'get_diagram', at(id))).components.find(
			(c: { name: string }) => c.name === name
		);

	it('changes the type and all that goes with it in one call, then clears it', async () => {
		const { client, id } = await setup();
		await call(client, 'add_component', { ...at(id), type: 'database', name: 'Store' });
		await call(client, 'set_component', {
			...at(id),
			component: 'Store',
			type: 'service',
			name: 'Api',
			skin: 'nextjs',
			runtime: 'bun',
			hosting: 'docker',
			provider: 'hetzner'
		});
		expect(await read(client, id, 'Api')).toMatchObject({
			type: 'service',
			skin: 'nextjs',
			runtime: 'bun',
			hosting: 'docker',
			provider: 'hetzner'
		});
		// Left out, they stay.
		await call(client, 'set_component', { ...at(id), component: 'Api', hosting: 'vm' });
		expect(await read(client, id, 'Api')).toMatchObject({ skin: 'nextjs', runtime: 'bun' });
		await call(client, 'set_component', {
			...at(id),
			component: 'Api',
			skin: 'generic',
			runtime: 'none',
			hosting: 'none',
			provider: 'none'
		});
		const cleared = await read(client, id, 'Api');
		for (const field of ['skin', 'runtime', 'hosting', 'provider']) {
			expect(cleared).not.toHaveProperty(field);
		}
	});

	it('adds a Job with its Runtime, and says a Runtime is no Skin', async () => {
		const { client, id } = await setup();
		const job = { ...at(id), type: 'job', name: 'Nightly export' };
		const refused = await call(client, 'add_component', { ...job, skin: 'python' });
		expect(refused.error).toContain(`"python" is a job's runtime: set it with runtime.`);
		await call(client, 'add_component', { ...job, skin: 'airflow', runtime: 'python' });
		expect(await read(client, id, 'Nightly export')).toMatchObject({
			type: 'job',
			skin: 'airflow',
			runtime: 'python'
		});
	});

	it('refuses a Skin and a Runtime that do not go together, an older pair still editable', async () => {
		const { client, id, browser } = await setup();
		const refused = async (tool: string, args: object) =>
			(await call(client, tool, { ...at(id), ...args })).error;
		const api = { type: 'service', name: 'Api' };
		expect(await refused('add_component', { ...api, skin: 'nestjs', runtime: 'java' })).toBe(
			'NestJS runs on nodejs, bun.'
		);
		expect(await refused('add_component', { ...api, skin: 'stripe', runtime: 'go' })).toBe(
			'Stripe takes no runtime: give runtime "none" with it.'
		);
		await call(client, 'add_component', { ...at(id), ...api, runtime: 'java' });
		const set = (args: object) => refused('set_component', { component: 'Api', ...args });
		expect(await set({ skin: 'django' })).toBe('Django runs on python.');
		expect(await set({ skin: 'stripe' })).toMatch(/^Stripe takes no runtime/);
		const unchanged = await read(client, id, 'Api');
		expect(unchanged).toMatchObject({ runtime: 'java' });
		expect(unchanged).not.toHaveProperty('skin');
		expect(await set({ skin: 'stripe', runtime: 'none' })).toBeUndefined();
		expect(await set({ skin: 'spring-boot', runtime: 'java' })).toBeUndefined();
		expect(await set({ runtime: 'go' })).toBe(
			'Spring Boot runs on java. Give skin "generic", or one that runs on go, with it.'
		);

		// A pair from before the rule: renamed, moved or hosted, it stays as it is.
		const d = browser.diagrams().find((x) => x.kind === 'system')!.id;
		const node = browser.nodes(d).find((n) => n.name === 'Api')!;
		const nodes = (browser.doc.getMap('diagrams').get(d) as Y.Map<unknown>).get('nodes');
		(nodes as Y.Map<Y.Map<unknown>>).get(node.id)!.set('skin', 'nestjs');
		await vi.waitFor(async () =>
			expect(await read(client, id, 'Api')).toMatchObject({ skin: 'nestjs', runtime: 'java' })
		);
		expect(await set({ name: 'Orders', hosting: 'vm' })).toBeUndefined();
		expect(await read(client, id, 'Orders')).toMatchObject({ skin: 'nestjs', runtime: 'java' });
	});

	it('checks against the type the call gives, and writes nothing when refused', async () => {
		const { client, id } = await setup();
		await call(client, 'add_component', { ...at(id), type: 'service', name: 'Api' });
		const refused = async (args: object) =>
			(await call(client, 'set_component', { ...at(id), component: 'Api', name: 'X', ...args }))
				.error;
		expect(await refused({ type: 'person', hosting: 'vm' })).toBe('A person has no hosting.');
		expect(await refused({ type: 'person', provider: 'aws' })).toBe('A person has no provider.');
		expect(await refused({ type: 'client', hosting: 'vm' })).toBe('A client has no hosting.');
		expect(await refused({ type: 'client', provider: 'aws' })).toBe('A client has no provider.');
		expect(await refused({ type: 'disk', hosting: 'vm' })).toBe('A disk has no hosting.');
		expect(await refused({ type: 'database', runtime: 'go' })).toBe(
			'Only a service or a job has a runtime.'
		);
		expect(await refused({ disk_kind: 'ssd' })).toBe('Only a disk has a disk_kind.');
		expect(await refused({ type: 'database', skin: 'nextjs' })).toMatch(/^No "nextjs" Skin for a/);
		expect(await refused({ type: 'disk', zone: 'Nowhere', disk_kind: 'ssd' })).toMatch(/Nowhere/);
		const unchanged = await read(client, id, 'Api');
		expect(unchanged).toMatchObject({ type: 'service' });
		expect(unchanged).not.toHaveProperty('skin');
		// Clearing what a type never has is harmless.
		const cleared = await call(client, 'set_component', {
			...at(id),
			component: 'Api',
			type: 'person',
			hosting: 'none',
			provider: 'none',
			runtime: 'none',
			disk_kind: 'none'
		});
		expect(cleared.error).toBeUndefined();
	});

	it.each([
		['a longer name', { name: 'A very long name '.repeat(10).trim() }],
		['a longer name, asked to stay', { name: 'A very long name '.repeat(10).trim(), zone: 'VPC' }]
	])('grows its Zone to keep it: %s', async (_case, change) => {
		const { client, id } = await setup();
		await call(client, 'add_zone', { ...at(id), name: 'VPC' });
		await call(client, 'add_component', { ...at(id), type: 'service', name: 'Api', zone: 'VPC' });
		await call(client, 'set_component', { ...at(id), component: 'Api', ...change });
		const { zones, components } = await call(client, 'get_diagram', at(id));
		expect(components[0].zone.name).toBe('VPC');
		expect(components[0].x + components[0].width).toBeLessThanOrEqual(zones[0].x + zones[0].width);
	});

	// Long enough for a look to widen its box.
	const API_NAME = 'Payments and refunds';
	/** A Zone with a Component placed right against its bottom right corner. */
	async function atTheEdge(client: Client, id: string, look: object) {
		await call(client, 'add_zone', { ...at(id), name: 'VPC' });
		await call(client, 'add_component', { ...at(id), type: 'service', name: API_NAME, ...look });
		const { zones, components } = await call(client, 'get_diagram', at(id));
		const [zone, api] = [zones[0], components[0]];
		await call(client, 'set_component', {
			...at(id),
			component: API_NAME,
			x: zone.x + zone.width - api.width,
			y: zone.y + zone.height - api.height
		});
		return zone as { width: number; height: number };
	}
	const zoneNow = async (client: Client, id: string) =>
		(await call(client, 'get_diagram', at(id))).zones[0];

	it('leaves its Zone as it is when it shrinks', async () => {
		const { client, id } = await setup();
		const zone = await atTheEdge(client, id, { skin: 'nextjs' });
		await call(client, 'set_component', { ...at(id), component: API_NAME, skin: 'generic' });
		expect(await zoneNow(client, id)).toMatchObject({ width: zone.width, height: zone.height });
	});

	it('ends outside every Zone when asked, even once small enough to fit in one', async () => {
		const { client, id } = await setup();
		await call(client, 'add_zone', { ...at(id), name: 'VPC' });
		const long = 'Payments and refunds';
		// Too wide for where it is, so outside, until its name is short.
		const place = async () => {
			await call(client, 'set_component', { ...at(id), component: 'Api', name: long });
			const { width } = await read(client, id, long);
			const zone = await zoneNow(client, id);
			await call(client, 'set_component', {
				...at(id),
				component: long,
				x: zone.x + zone.width - width + 10,
				y: zone.y + 60
			});
			expect((await read(client, id, long)).zone).toBeUndefined();
		};
		await call(client, 'add_component', { ...at(id), type: 'service', name: 'Api', zone: 'VPC' });
		await place();
		await call(client, 'set_component', { ...at(id), component: long, name: 'Api' });
		expect((await read(client, id, 'Api')).zone.name).toBe('VPC');
		await place();
		await call(client, 'set_component', { ...at(id), component: long, name: 'Api', zone: 'none' });
		expect((await read(client, id, 'Api')).zone).toBeUndefined();
	});

	it('refuses a call that changes nothing, a misnamed field included', async () => {
		const { client, id } = await setup();
		await call(client, 'add_component', { ...at(id), type: 'disk', name: 'SSD' });
		const set = (args: object) =>
			call(client, 'set_component', { ...at(id), component: 'SSD', ...args });
		expect((await set({})).error).toMatch(/^Give what to change: type, name/);
		expect((await set({ kind: 'ssd' })).error).toMatch(/Unknown argument "kind"/);
	});
});

describe('MCP Areas', () => {
	const at = (id: string) => ({ project: id, diagram: 'Data' });
	const area = async (client: Client, id: string) =>
		(await call(client, 'get_diagram', at(id))).areas[0];

	it('draws one around elements, changes it, moves and deletes it', async () => {
		const { client, id } = await setup();
		await call(client, 'add_entity', { ...at(id), name: 'Customer' });
		await call(client, 'add_entity', { ...at(id), name: 'Order' });
		const added = await call(client, 'add_area', {
			...at(id),
			label: 'Sales',
			color: 'orange',
			around: ['Customer', 'Order']
		});
		const { entities, areas } = await call(client, 'get_diagram', at(id));
		expect(areas).toMatchObject([{ id: added.id, label: 'Sales', color: 'orange' }]);
		for (const e of entities) {
			expect(e.x).toBeGreaterThan(areas[0].x);
			expect(e.x + e.width).toBeLessThan(areas[0].x + areas[0].width);
			expect(e.y).toBeGreaterThan(areas[0].y);
			expect(e.y + e.height).toBeLessThan(areas[0].y + areas[0].height);
		}
		await call(client, 'set_area', { ...at(id), area: 'Sales', label: '', color: 'teal', x: 7 });
		const changed = await area(client, id);
		expect(changed).not.toHaveProperty('label');
		expect({ ...changed, label: 'Sales' }).toEqual({ ...areas[0], color: 'teal', x: 7 });
		await call(client, 'move_elements', {
			...at(id),
			moves: [{ element: added.id, x: 1, y: 2 }]
		});
		const before = await area(client, id);
		expect(before).toMatchObject({ x: 1, y: 2 });
		await call(client, 'layout_diagram', at(id));
		expect(await area(client, id)).toEqual(before);
		await call(client, 'delete_elements', { ...at(id), elements: [added.id] });
		expect(await area(client, id)).toBeUndefined();
	});

	it('does not move where new elements go', async () => {
		const { client, id } = await setup();
		await call(client, 'add_entity', { ...at(id), name: 'Customer' });
		await call(client, 'add_area', { ...at(id), x: -900, y: -900, width: 4000, height: 4000 });
		await call(client, 'add_entity', { ...at(id), name: 'Order' });
		const { entities } = await call(client, 'get_diagram', at(id));
		expect(entities[1]).toMatchObject({ x: SLOT.width, y: 0 });
		const note = await call(client, 'add_note', { ...at(id), text: 'x', near: 'Order' });
		expect(note.error).toBeUndefined();
	});

	it('refuses what makes no sense', async () => {
		const { client, id } = await setup();
		const refused = async (tool: string, args: object) =>
			(await call(client, tool, { ...at(id), ...args })).error;
		const box = { x: 0, y: 0, width: 100, height: 100 };
		expect(await refused('add_area', { x: 0, y: 0, width: 100 })).toBe(
			'Give around, or x, y, width and height.'
		);
		expect(await refused('add_area', { around: ['Nope'] })).toMatch(/^No element "Nope"/);
		expect(await refused('add_area', { around: ['Nope'], x: 1 })).toMatch(/not both/);
		expect(await refused('add_area', { ...box, diagram: 'Architecture' })).toBe(
			'"Architecture" is not an MCD.'
		);
		const { id: areaId } = await call(client, 'add_area', { ...at(id), ...box, label: 'A' });
		expect(await refused('set_area', { area: 'A' })).toMatch(/^Give a label/);
		expect(await refused('set_area', { area: 'B', x: 1 })).toMatch(/^No area "B"\. Known: A/);
		await call(client, 'add_area', { ...at(id), ...box });
		expect(await refused('set_area', { area: '', x: 1 })).toMatch(/Known: .*area \(/);
		expect(await refused('rename_element', { element: areaId, name: 'B' })).toMatch(/^No element/);
		expect(await refused('add_attribute', { element: areaId, attribute: { name: 'x' } })).toMatch(
			/^No element/
		);
		const { areas } = await call(client, 'get_diagram', at(id));
		expect(areas.find((a: { id: string }) => a.id === areaId)).toMatchObject({
			...box,
			label: 'A'
		});
	});
});

describe('MCP label_position', () => {
	it('puts a label along its Connection, reads it back and gives it back to the automatic placing', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		for (const name of ['A', 'B']) {
			await act('add_component', { type: 'service', name });
		}
		const { id: connection } = await act('connect_components', {
			from: 'A',
			to: 'B',
			label: 'GET',
			label_position: 0.2
		});
		const position = async () => (await act('get_diagram')).connections[0].label_position;
		expect(await position()).toBe(0.2);
		await act('set_connection', { connection, label_position: 0.75 });
		expect(await position()).toBe(0.75);
		await act('set_connection', { connection, label: 'POST' });
		expect(await position()).toBe(0.75);
		await act('set_connection', { connection, label_position: null });
		expect(await position()).toBeUndefined();
		for (const bad of [-0.1, 1.5, 'middle']) {
			const result = (await client
				.callTool({
					name: 'set_connection',
					arguments: { ...at, connection, label_position: bad }
				})
				.catch(() => ({ isError: true }))) as { isError?: boolean };
			expect(result.isError).toBe(true);
		}
		expect(await position()).toBeUndefined();
	});
});

describe('MCP Anchors', () => {
	it('attaches the ends of a Connection, moves and swaps them, and refuses what makes no sense', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		for (const name of ['A', 'B', 'C']) {
			await act('add_component', { type: 'service', name });
		}
		await act('add_zone', { name: 'VPC' });
		const { id: connection } = await act('connect_components', {
			from: 'A',
			to: 'B',
			label: 'GET',
			from_anchor: 'top-left'
		});
		// An automatic Anchor is left out of the read.
		const read = async () => ({
			from_anchor: null,
			to_anchor: null,
			...(await act('get_diagram')).connections[0]
		});
		const set = (args: object) => act('set_connection', { connection, ...args });
		expect(await read()).toMatchObject({ from_anchor: 'top-left', to_anchor: null });
		await set({ to_anchor: 'bottom' });
		expect(await read()).toMatchObject({ from_anchor: 'top-left', to_anchor: 'bottom' });
		// To another Component: automatic there, unless said.
		await set({ to: 'C' });
		expect(await read()).toMatchObject({ from: 'A', to: 'C', label: 'GET', to_anchor: null });
		await set({ to: 'B', to_anchor: 'right-top' });
		expect(await read()).toMatchObject({ to: 'B', to_anchor: 'right-top' });
		await set({ from_anchor: null });
		expect(await read()).toMatchObject({ from_anchor: null, to_anchor: 'right-top' });
		await set({ from: 'B', to: 'A', from_anchor: 'left' });
		expect(await read()).toMatchObject({
			from: 'B',
			to: 'A',
			from_anchor: 'left',
			to_anchor: null
		});

		// The end it is already attached to keeps its Anchor.
		await set({ from: 'B', to: 'C' });
		expect(await read()).toMatchObject({
			from: 'B',
			to: 'C',
			from_anchor: 'left',
			to_anchor: null
		});
		await set({ to: 'A' });

		const before = await read();
		expect((await set({ to: 'B', label: 'X' })).error).toBe(
			'A Component cannot connect to itself.'
		);
		expect((await set({ to: 'VPC', label: 'X' })).error).toMatch(/^No component "VPC"/);
		expect((await set({ to: 'Nope', label: 'X' })).error).toMatch(/^No component "Nope"/);
		const bad = (await client
			.callTool({ name: 'set_connection', arguments: { ...at, connection, to_anchor: 'middle' } })
			.catch(() => ({ isError: true }))) as { isError?: boolean };
		expect(bad.isError).toBe(true);
		expect(await read()).toEqual(before);
	});
});

describe('MCP and a Connection from a Component to itself', () => {
	it('changes what it can, and takes it elsewhere', async () => {
		const { client, id, browser } = await setup();
		const at = { project: id, diagram: 'Architecture' };
		const act = on(client, at);
		for (const name of ['A', 'B']) {
			await act('add_component', { type: 'service', name });
		}
		const { id: connection } = await act('connect_components', { from: 'A', to: 'B' });
		const d = browser.diagrams()[0].id;
		await vi.waitFor(() => expect(browser.edges(d)).toHaveLength(1));
		// As two peers moving both ends at once would leave it.
		const stored = browser.doc.getMap('diagrams') as never as Map<
			string,
			Map<string, Map<string, { set(key: string, value: unknown): void }>>
		>;
		stored.get(d)!.get('edges')!.get(connection)!.set('target', browser.edges(d)[0].source);
		const read = async () => (await act('get_diagram')).connections[0];
		await vi.waitFor(async () => expect(await read()).toMatchObject({ from: 'A', to: 'A' }));
		const set = (args: object) => act('set_connection', { connection, ...args });
		expect((await set({ label: 'again', from_anchor: 'top' })).error).toBeUndefined();
		expect(await read()).toMatchObject({ label: 'again', from_anchor: 'top' });
		expect((await set({ from: 'B', to: 'B' })).error).toBe('A Component cannot connect to itself.');
		await set({ to: 'B' });
		expect(await read()).toMatchObject({ from: 'A', to: 'B', from_anchor: 'top' });
	});
});

describe('MCP Views', () => {
	const at = (id: string) => ({ project: id, diagram: 'Data' });
	const views = async (client: Client, id: string) =>
		(await call(client, 'get_diagram', at(id))).views;

	it('adds a View reading Entities, changes it, writes it in the SQL and deletes it', async () => {
		const { client, id } = await setup();
		await call(client, 'add_entity', { ...at(id), name: 'Customer' });
		await call(client, 'add_entity', { ...at(id), name: 'Order' });
		const added = await call(client, 'add_view', {
			...at(id),
			name: 'customer_names',
			sql: 'SELECT id, upper(id::text) AS label\nFROM customer',
			reads: ['Customer'],
			comment: 'All of them'
		});
		const [view] = await views(client, id);
		expect(view).toMatchObject({
			id: added.id,
			name: 'customer_names',
			comment: 'All of them',
			columns: ['id', 'label'],
			reads: [{ name: 'Customer' }]
		});
		const sql = await call(client, 'get_mcd_sql', at(id));
		expect(sql.sql).toContain(
			'CREATE VIEW customer_names AS\nSELECT id, upper(id::text) AS label\nFROM customer;'
		);
		expect(sql.mld).toContain('customer_names = (customer);');
		expect(sql.warnings).toEqual([]);

		await call(client, 'set_view', {
			...at(id),
			view: 'customer_names',
			name: 'orders_view',
			sql: 'SELECT * FROM "order"',
			materialized: true,
			comment: null,
			reads: ['Order']
		});
		expect((await views(client, id))[0]).toMatchObject({
			name: 'orders_view',
			materialized: true,
			columns: ['*'],
			reads: [{ name: 'Order' }]
		});
		expect((await call(client, 'get_mcd_sql', at(id))).sql).toContain(
			'CREATE MATERIALIZED VIEW orders_view AS'
		);
		const svg = await client.callTool({
			name: 'export_diagram',
			arguments: { ...at(id), inline: true }
		});
		expect(JSON.stringify(svg)).toContain('MATERIALIZED VIEW');

		await call(client, 'rename_element', { ...at(id), element: 'orders_view', name: 'v' });
		await call(client, 'layout_diagram', at(id));
		await call(client, 'move_elements', { ...at(id), moves: [{ element: 'v', x: 5, y: 6 }] });
		expect((await views(client, id))[0]).toMatchObject({ name: 'v', x: 5, y: 6 });
		await call(client, 'delete_elements', { ...at(id), elements: ['Order'] });
		expect((await views(client, id))[0]).not.toHaveProperty('reads');
		await call(client, 'delete_elements', { ...at(id), elements: ['v'] });
		expect(await views(client, id)).toEqual([]);
	});

	it('refuses a query that could escape, what a View cannot read, and a call changing nothing', async () => {
		const { client, id } = await setup();
		const refused = async (tool: string, args: object) =>
			(await call(client, tool, { ...at(id), ...args })).error;
		await call(client, 'add_entity', { ...at(id), name: 'Customer' });
		await call(client, 'add_note', { ...at(id), text: 'hello' });
		expect(await refused('add_view', { name: 'v', sql: 'SELECT 1; DROP TABLE customer' })).toBe(
			'A View’s query cannot hold ";" outside quotes: it would end the view.'
		);
		expect(await refused('add_view', { name: 'v', sql: 'DELETE FROM customer' })).toBe(
			'A View starts with SELECT or WITH.'
		);
		expect(await refused('add_view', { name: 'v', sql: 'SELECT 1', reads: ['Nope'] })).toMatch(
			/^No Entity, Association or View "Nope"/
		);
		expect(await refused('add_view', { name: 'v', sql: 'SELECT 1', diagram: 'Architecture' })).toBe(
			'"Architecture" is not an MCD.'
		);
		expect(await views(client, id)).toEqual([]);

		await call(client, 'add_view', { ...at(id), name: 'v', sql: 'SELECT 1 AS one' });
		expect(await refused('set_view', { view: 'v' })).toMatch(/^Give a name, sql/);
		expect(await refused('set_view', { view: 'v', reads: ['v'] })).toMatch(/^No Entity/);
		expect(await refused('set_view', { view: 'v', sql: 'SELECT 1 -- x', name: 'w' })).toBe(
			'A View’s query cannot hold an SQL comment.'
		);
		expect((await views(client, id))[0]).toMatchObject({ name: 'v', sql: 'SELECT 1 AS one' });
		expect(await refused('set_view', { view: 'Customer', name: 'x' })).toMatch(/^No view/);
	});

	it('adds a View and its links in a batch', async () => {
		const { client, id } = await setup();
		const result = await call(client, 'batch', {
			project: id,
			operations: [
				{ tool: 'add_entity', args: { diagram: 'Data', name: 'Customer' } },
				{
					tool: 'add_view',
					args: { diagram: 'Data', name: 'v', sql: 'SELECT * FROM customer', reads: [{ $ref: 1 }] }
				}
			]
		});
		expect(result.error).toBeUndefined();
		expect((await views(client, id))[0].reads).toEqual([
			{ id: result.results[0].id, name: 'Customer' }
		]);
	});
});

describe('MCP arguments', () => {
	it('refuses an argument it does not know, at any depth, and writes nothing', async () => {
		const { client, id } = await setup();
		const data = { project: id, diagram: 'Data' };
		await call(client, 'add_entity', { ...data, name: 'Order' });
		await call(client, 'add_entity', { ...data, name: 'Customer' });
		const refusals: [string, object, string][] = [
			['add_component', { diagram: 'Architecture', type: 'service', name: 'A', x: 1 }, '"x"'],
			['add_entity', { name: 'A', attributes: [{ name: 'a', nullable: true }] }, '"nullable"'],
			['add_attribute', { element: 'Order', attribute: { name: 'a', types: 'x' } }, '"types"'],
			['move_elements', { moves: [{ element: 'Order', x: 1, left: 2 }] }, '"left"'],
			[
				'add_association',
				{
					name: 'places',
					from: { entity: 'Order', cardinality: '1,1' },
					to: { entity: 'Customer', cardinality: '0,n' },
					attributes: [{ name: 'at', identifier: true }]
				},
				'"identifier"'
			]
		];
		const before = await call(client, 'export_project', { project: id });
		for (const [tool, args, key] of refusals) {
			const alone = await call(client, tool, { ...data, ...args });
			expect(alone.error, tool).toContain(`Unknown argument ${key}. Accepted: `);
			const batch = await call(client, 'batch', {
				project: id,
				operations: [{ tool, args: { diagram: 'Data', ...args } }]
			});
			expect(batch.error, tool).toContain(`Unknown argument ${key}. Accepted: `);
		}
		const misnamed = await call(client, 'batch', {
			project: id,
			operations: [{ tool: 'add_entity', arguments: { ...data, name: 'A' } }]
		});
		expect(misnamed.error).toContain('Unknown argument "arguments". Accepted: tool, args');
		expect(await call(client, 'export_project', { project: id })).toEqual(before);
	});

	it('takes the project of a batch again in an operation, not another one', async () => {
		const { client, id } = await setup();
		const add = (project: string) =>
			call(client, 'batch', {
				project: id,
				operations: [{ tool: 'add_entity', args: { project, diagram: 'Data', name: 'Order' } }]
			});
		expect((await add(id)).results).toHaveLength(1);
		expect((await add(`https://example.test/s/${id}`)).results).toHaveLength(1);
		expect((await add(crypto.randomUUID())).error).toMatch(
			/^Operation 1 \(add_entity\): Every operation is on the project given to batch\./
		);
	});

	it('refuses a call that gives nothing to change', async () => {
		const { client, id } = await setup();
		const data = on(client, { project: id, diagram: 'Data' });
		const system = on(client, { project: id, diagram: 'Architecture' });
		await system('add_zone', { name: 'VPC' });
		await data('add_entity', { name: 'Order' });
		await data('add_association', {
			name: 'follows',
			from: { entity: 'Order', cardinality: '0,1' },
			to: { entity: 'Order', cardinality: '0,n' }
		});
		const refused = [
			await system('set_zone', { zone: 'VPC' }),
			await data('set_entity', { element: 'Order' }),
			await data('set_attribute', { element: 'Order', attribute: 'id' }),
			await data('set_cardinality', { association: 'follows', entity: 'Order' })
		];
		for (const { error } of refused) expect(error).toMatch(/^Give what to change: /);
		// An empty name is not a way to give nothing.
		await system('add_component', { type: 'service', name: 'API', skin: 'nextjs' });
		const empty = [
			await system('set_component', { component: 'API', skin: '' }),
			await system('add_component', { type: 'service', name: 'B', zone: '' }),
			await system('add_note', { text: 'B', near: '' }),
			await system('rename_element', { element: '', name: 'B' }),
			await system('export_diagram', { diagram: '' })
		];
		for (const { error } of empty) expect(error).toMatch(/Too small|>=1/);
	});

	it('renames an Entity or an Association with set_entity', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Data' });
		await act('add_entity', { name: 'Order' });
		await act('add_association', {
			name: 'follows',
			from: { entity: 'Order', cardinality: '0,1' },
			to: { entity: 'Order', cardinality: '0,n' }
		});
		await act('set_entity', { element: 'Order', name: 'Purchase', comment: 'What was bought' });
		await act('set_entity', { element: 'follows', name: 'comes after' });
		const { entities, associations } = await act('get_diagram');
		expect(entities).toMatchObject([{ name: 'Purchase', comment: 'What was bought' }]);
		expect(associations).toMatchObject([{ name: 'comes after' }]);
	});

	it('refuses a new Attribute that is optional and in the Identifier, or auto-increment', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Data' });
		await act('add_entity', { name: 'Order' });
		const key = { name: 'a', identifier: true, optional: true };
		const serial = { name: 'a', type: 'serial', optional: true };
		const errors = async (attribute: object) => [
			(await act('add_attribute', { element: 'Order', attribute })).error,
			(await act('add_entity', { name: 'X', attributes: [attribute] })).error
		];
		const never = 'never accepts NULL.';
		expect(await errors(key)).toEqual(Array(2).fill(`An Identifier ${never}`));
		expect(await errors(serial)).toEqual(
			Array(2).fill(`An auto-increment (serial) Attribute ${never}`)
		);
		expect((await act('get_diagram')).entities).toHaveLength(1);
	});
});

describe('MCP get_diagram', () => {
	const raw = async (client: Client, args: object) => {
		const result = await client.callTool({ name: 'get_diagram', arguments: { ...args } });
		return (result.content as { text: string }[])[0].text;
	};

	it('answers without indentation nor empty fields, the lists of elements always there', async () => {
		const { client, id } = await setup();
		const at = { project: id, diagram: 'Data' };
		await call(client, 'add_entity', {
			...at,
			name: 'Order',
			attributes: [{ name: 'price', type: 'decimal(8,2)', identifier: true }, { name: 'note' }]
		});
		const text = await raw(client, at);
		expect(text).not.toMatch(/\n|null|false|""/);
		const { entities, views, areas } = JSON.parse(text);
		expect([views, areas]).toEqual([[], []]);
		expect(entities[0].attributes).toEqual([
			{ id: expect.any(String), name: 'price', identifier: true, type: 'decimal(8,2)' },
			{ id: expect.any(String), name: 'note', type: 'text' }
		]);
		// At the origin, 0 is a place, not an empty field.
		expect(entities[0]).toMatchObject({ x: 0, y: 0 });
	});

	it('names an end by its id where several elements share its name', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		const { id: first } = await act('add_component', { type: 'service', name: 'API' });
		const { id: second } = await act('add_component', { type: 'service', name: 'API' });
		await act('add_component', { type: 'database', name: 'DB' });
		await act('connect_components', { from: second, to: 'DB' });
		expect((await act('get_diagram')).connections).toMatchObject([{ from: second, to: 'DB' }]);

		const data = on(client, { project: id, diagram: 'Data' });
		const { id: tag } = await data('add_entity', { name: 'Tag' });
		await data('add_entity', { name: 'Tag' });
		await data('add_entity', { name: 'Post' });
		await data('add_association', {
			name: 'has',
			from: { entity: 'Post', cardinality: '0,n' },
			to: { entity: tag, cardinality: '0,n' }
		});
		await data('set_inheritance', { entity: tag, parent: 'Post' });
		const { associations, inheritances } = await data('get_diagram');
		expect(associations[0].legs.map((l: { entity: string }) => l.entity)).toEqual(['Post', tag]);
		expect(inheritances).toMatchObject([{ parent: 'Post', children: [tag] }]);

		await act('set_component', { component: first, name: 'Admin API' });
		expect((await act('get_diagram')).connections).toMatchObject([{ from: 'API', to: 'DB' }]);
	});
});

describe('MCP add_note near', () => {
	type Box = { id: string; name: string; x: number; y: number; width: number; height: number };
	/** The empty space between two boxes, in a straight line. */
	const between = (a: Box, b: Box) =>
		Math.hypot(
			Math.max(a.x - (b.x + b.width), b.x - (a.x + a.width), 0),
			Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height), 0)
		);
	const nearest = (note: Box, boxes: Box[]) =>
		[...boxes].sort((a, b) => between(note, a) - between(note, b))[0];

	it.each(['A short one', 'A long one, '.repeat(20)])(
		'lands beside its element among others, and stays there through a layout: %s',
		async (text) => {
			const { client, id } = await setup();
			const act = on(client, { project: id, diagram: 'Architecture' });
			const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
			for (const name of names) await act('add_component', { type: 'service', name });
			for (const to of names.slice(1)) await act('connect_components', { from: 'A', to });
			await act('add_note', { text, near: 'B' });
			const read = async () => {
				const { notes, components } = await act('get_diagram');
				const b = components.find((c: Box) => c.name === 'B');
				return { nearest: nearest(notes[0], components).name, far: between(notes[0], b) };
			};
			const added = await read();
			expect(added.nearest).toBe('B');
			expect(added.far).toBeGreaterThan(0);
			await act('layout_diagram');
			expect((await read()).far).toBeGreaterThan(0);
			expect((await read()).far).toBeLessThanOrEqual(added.far + 100);
		}
	);

	it('goes to the side where no other element is nearer, however crowded the others', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		const places = { B: [0, 0], Right: [300, 0], Under: [0, 150], Over: [0, -150] };
		for (const [name, [x, y]] of Object.entries(places)) {
			await act('add_component', { type: 'service', name });
			await act('set_component', { component: name, x, y });
		}
		await act('add_note', { text: 'About B', near: 'B' });
		const { notes, components } = await act('get_diagram');
		expect(nearest(notes[0], components).name).toBe('B');
		expect(notes[0].x).toBeLessThan(0);
	});

	it('stays in the Zone of its element, which grows for it alone', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		await act('add_zone', { name: 'VPC' });
		for (const name of ['A', 'B', 'C']) {
			await act('add_component', { type: 'service', name, zone: 'VPC' });
		}
		await act('add_component', { type: 'service', name: 'Outside' });
		await act('add_note', { text: 'About C, '.repeat(12), near: 'C' });
		await act('add_note', { text: 'About the VPC', near: 'VPC' });
		const { notes, components } = await act('get_diagram');
		expect(notes[0].zone).toMatchObject({ name: 'VPC' });
		expect(nearest(notes[0], components).name).toBe('C');
		expect(notes[1]).not.toHaveProperty('zone');
		const zones = components.map((c: { zone?: { name: string } }) => c.zone?.name);
		expect(zones).toEqual(['VPC', 'VPC', 'VPC', undefined]);
		expect(anyOverlap([...notes, ...components])).toBe(false);
	});
});

describe('MCP add_note near, without room', () => {
	it('says that the Note is not beside its element', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		const place = async (name: string, x: number, y: number) => {
			await act('add_component', { type: 'service', name });
			await act('set_component', { component: name, x, y });
		};
		// Boxes on every side, closer than a Note fits.
		for (const x of [-170, 0, 170]) {
			for (const y of [-80, 0, 80]) await place(x || y ? `${x} ${y}` : 'B', x, y);
		}
		const surrounded = await act('add_note', { text: 'About B', near: 'B' });
		expect(surrounded.hint).toMatch(/^No room for the Note beside "B": it is nearer to ".+"\./);
		await place('Alone', 3000, 3000);
		expect(await act('add_note', { text: 'Beside it', near: 'Alone' })).not.toHaveProperty('hint');
	});
});

describe('MCP errors', () => {
	it('stops at a few ids when many elements share a name', async () => {
		const { client, id } = await setup();
		const add = {
			tool: 'add_component',
			args: { diagram: 'Architecture', type: 'service', name: 'API' }
		};
		await call(client, 'batch', { project: id, operations: Array(30).fill(add) });
		const act = on(client, { project: id, diagram: 'Architecture' });
		const { error } = await act('set_component', { component: 'API', name: 'X' });
		expect(error).toMatch(
			/^Several \w+s are named "API": (\S+, ){7}\S+ and 22 more\. Use an id\.$/
		);
	});

	it('explains a $ref in place of the arguments of an operation', async () => {
		const { client, id } = await setup();
		const { error } = await call(client, 'batch', {
			project: id,
			operations: [
				{ tool: 'add_diagram', args: { name: 'New', kind: 'system' } },
				{ tool: 'layout_diagram', args: { $ref: 1 } }
			]
		});
		expect(error).toMatch(/^Operation 2 \(layout_diagram\): args is an object/);
	});

	it('lists the closest names first, and not all of a big Diagram', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		await call(client, 'batch', {
			project: id,
			operations: [...Array.from({ length: 30 }, (_, i) => `Worker ${i}`), 'Ticketing API'].map(
				(name) => ({
					tool: 'add_component',
					args: { diagram: 'Architecture', type: 'service', name }
				})
			)
		});
		// A name of one letter is part of nearly any other: not what was meant.
		await act('add_component', { type: 'service', name: 'T' });
		const { error } = await act('set_component', { component: 'Tiketing API', name: 'X' });
		expect(error).toMatch(
			/^No component "Tiketing API"\. Known, the closest first: Ticketing API \(/
		);
		expect(error).toMatch(/ and 24 more\.$/);
		// However long the name asked for, the answer is not.
		const started = performance.now();
		await act('set_component', { component: 'x'.repeat(1_000_000), name: 'X' });
		expect(performance.now() - started).toBeLessThan(1000);
	});

	it('says when to come back past the rate limit', async () => {
		const { client, server, id } = await setup({ maxMcpRequestsPerMinute: 5 });
		for (let i = 0; i < 5; i++) {
			await client.callTool({ name: 'get_project', arguments: { project: id } }).catch(() => null);
		}
		const response = await fetch(`http://127.0.0.1:${server.port}/mcp`, { method: 'POST' });
		expect(response.status).toBe(429);
		const seconds = Number(response.headers.get('retry-after'));
		expect(seconds).toBeGreaterThan(0);
		expect(seconds).toBeLessThanOrEqual(60);
		const { error } = (await response.json()) as { error: { message: string } };
		expect(error.message).toContain(`Try again in ${seconds} s`);
	});
});

describe('MCP tool list', () => {
	it('says which tools read, add, change and delete, and how to start', async () => {
		const { client } = await setup();
		const { tools } = await client.listTools();
		const named = (test: (hints: NonNullable<(typeof tools)[number]['annotations']>) => unknown) =>
			tools.filter((t) => test(t.annotations!)).map((t) => t.name);
		expect(named((h) => h.readOnlyHint)).toEqual([
			'get_project',
			'get_diagram',
			'export_project',
			'get_mcd_sql',
			'export_diagram'
		]);
		// Only what adds and changes nothing else is not destructive.
		expect(
			named((h) => h.destructiveHint === false).filter((name) => !name.startsWith('add_'))
		).toEqual(['duplicate_diagram', 'connect_components']);
		expect(
			named((h) => !h.readOnlyHint && h.destructiveHint !== false && !h.idempotentHint)
		).toEqual(['layout_diagram', 'move_elements', 'batch']);
		expect(named((h) => h.openWorldHint)).toEqual([]);
		expect(tools.every((t) => t.inputSchema.additionalProperties === false)).toBe(true);
		expect(client.getInstructions()).toContain('get_project');
	});
});

describe('MCP image links', () => {
	it('answers a link to each image, which says nothing of the Project and runs nothing', async () => {
		const { client, id, server } = await setup();
		await call(client, 'add_diagram', { project: id, kind: 'system', name: "L'été / 2" });
		await call(client, 'add_note', { project: id, diagram: "L'été / 2", text: 'Drawn' });
		const { images, empty_not_drawn } = await call(client, 'export_diagram', { project: id });
		expect(empty_not_drawn).toEqual(['Architecture', 'Data']);
		expect(images).toEqual([{ diagram: "L'été / 2", url: expect.any(String) }]);
		const { url } = images[0];
		expect(url).toMatch(
			new RegExp(`^http://127\\.0\\.0\\.1:${server.port}/exports/[0-9a-f]{32}\\.svg$`)
		);

		const image = await fetch(url);
		expect(image.status).toBe(200);
		expect(await image.text()).toMatch(/^<svg xmlns.*Drawn/s);
		expect(image.headers.get('content-type')).toBe('image/svg+xml');
		expect(image.headers.get('content-security-policy')).toMatch(/^default-src 'none';.*sandbox$/);
		expect(image.headers.get('cache-control')).toBe('private, no-store');
		expect(image.headers.get('content-disposition')).toBe(
			"inline; filename*=UTF-8''L%27%C3%A9t%C3%A9%20%2F%202.svg"
		);
		expect((await fetch(url, { method: 'POST' })).status).toBe(405);
		const unknown = await fetch(url.replace(/[0-9a-f]{32}/, 'a'.repeat(32)));
		expect(unknown.status).toBe(404);
		expect(await unknown.text()).toContain('export the Diagram again');
	});

	it('shows a Diagram as PNG, with a link to a sharper one', async () => {
		const { client, id } = await setup();
		const act = on(client, { project: id, diagram: 'Architecture' });
		const { id: api } = await act('add_component', { type: 'service', name: 'API' });
		const png = async (args: Record<string, unknown> = {}) => {
			const { content, isError } = await client.callTool({
				name: 'export_diagram',
				arguments: { project: id, format: 'png', ...args }
			});
			const [text, image] = content as { text?: string; data?: string; mimeType?: string }[];
			if (isError) return { error: text.text };
			return { ...JSON.parse(text.text!), image };
		};
		/** A PNG's width, from its header. */
		const width = (data: Buffer) => {
			expect(data.subarray(1, 4).toString()).toBe('PNG');
			return data.readUInt32BE(16);
		};

		const small = await png();
		expect(small.empty_not_drawn).toEqual(['Data']);
		expect(small.notes).toBeUndefined();
		expect(small.image.mimeType).toBe('image/png');
		const link = await fetch(small.images[0].url);
		expect(link.headers.get('content-type')).toBe('image/png');
		expect(link.headers.get('content-disposition')).toContain('Architecture.png');
		// Already small enough to look at: the same image.
		expect(Buffer.from(await link.arrayBuffer()).toString('base64')).toBe(small.image.data);
		expect((await fetch(small.images[0].url.replace(/png$/, 'svg'))).status).toBe(404);

		// Reduced for the agent, not in the link; and a name the fonts cannot draw.
		const { id: far } = await act('add_component', { type: 'service', name: '顧客' });
		await act('move_elements', { moves: [{ element: far, x: 5000, y: 0 }] });
		const wide = await png();
		expect(width(Buffer.from(wide.image.data, 'base64'))).toBe(2000);
		const sharp = Buffer.from(await (await fetch(wide.images[0].url)).arrayBuffer());
		expect(width(sharp)).toBeGreaterThan(9000);
		expect(wide.notes).toEqual([
			expect.stringMatching(/^Shown at 3\d% /),
			expect.stringMatching(/empty boxes.*: 顧 客$/)
		]);

		await act('move_elements', { moves: [{ element: api, x: -9_000_000, y: 0 }] });
		expect((await png()).error).toMatch(/^Too spread out/);

		await call(client, 'add_note', { project: id, diagram: 'Data', text: 'Drawn' });
		expect((await png()).error).toBe(
			'A PNG shows one Diagram at a time: give diagram (Architecture, Data).'
		);
		expect((await png({ diagram: 'Data' })).images[0].diagram).toBe('Data');
	});

	it('starts links with the address a trusted proxy gives, and ignores it otherwise', async () => {
		for (const trustProxy of [true, false]) {
			const { client, id, server } = await setup({ trustProxy });
			await call(client, 'add_note', { project: id, diagram: 'Data', text: 'Drawn' });
			const proxied = new Client({ name: 'proxied', version: '1.0.0' });
			await proxied.connect(
				new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${server.port}/mcp`), {
					requestInit: {
						headers: {
							'X-Forwarded-For': '203.0.113.9',
							'X-Forwarded-Proto': 'https',
							'X-Forwarded-Host': 'diagrams.example.test'
						}
					}
				})
			);
			cleanups.push(() => proxied.close());
			const { images } = await call(proxied, 'export_diagram', { project: id, diagram: 'Data' });
			expect(new URL(images[0].url).origin).toBe(
				trustProxy ? 'https://diagrams.example.test' : `http://127.0.0.1:${server.port}`
			);
		}
	});
});
