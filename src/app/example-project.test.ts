import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectDocument } from '@simple-modelisation/model/project.ts';
import { anyOverlap, estimatedSize } from '@simple-modelisation/model/layout.ts';
import { deriveMld } from '@simple-modelisation/model/sql/mld.ts';
import { ProjectRegistry } from '../document/registry';
import { addExample, offerExample, type ExampleStorage } from './example-project';
import file from './example-project.json';

/** A browser's storage in which everything works, but for what a test replaces. */
const storage = (replaced: Partial<ExampleStorage> = {}): ExampleStorage => ({
	store: async () => {},
	isListed: async () => true,
	remove: async () => {},
	...replaced
});
const answer = (body: string, status = 200) =>
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => new Response(body, { status }))
	);
const full = () => Promise.reject(new Error('full'));

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
	const kept = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => kept.get(key) ?? null,
		setItem: (key: string, value: string) => void kept.set(key, value)
	});
	answer('{"exampleProject":true}');
	logged = vi.spyOn(console, 'error').mockImplementation(() => {});
	return () => {
		vi.unstubAllGlobals();
		logged.mockRestore();
	};
});

describe('offerExample', () => {
	it('gives one copy, which does not come back once deleted', async () => {
		const registry = new ProjectRegistry();
		const mine = registry.create('Mine', 1);
		expect(await offerExample(registry, storage())).toBe(true);
		const [example] = registry.list();
		expect(example).toMatchObject({ name: file.name, shared: false });
		expect(registry.list()).toHaveLength(2);

		registry.remove(example.id);
		expect(await offerExample(registry, storage())).toBe(true);
		expect(registry.list().map((p) => p.id)).toEqual([mine.id]);
		expect(logged).not.toHaveBeenCalled();
	});

	it('gives one copy to two tabs opened together', async () => {
		const tabs = [new ProjectRegistry(), new ProjectRegistry()];
		await Promise.all(tabs.map((registry) => offerExample(registry, storage())));
		expect(tabs.flatMap((registry) => registry.list())).toHaveLength(1);
	});

	it.each([
		['the copy', { store: full }],
		['its entry in the list', { isListed: async () => false }]
	])('leaves nothing when %s cannot be stored, and tries again', async (_, broken) => {
		const registry = new ProjectRegistry();
		expect(await offerExample(registry, storage(broken))).toBe(true);
		expect(registry.list()).toEqual([]);
		expect(logged).toHaveBeenCalledOnce();

		await offerExample(registry, storage());
		expect(registry.list()).toHaveLength(1);
	});

	it('does not give another when the page closed just after the first was stored', async () => {
		// A closed page releases its lock; here it would be held for good.
		vi.stubGlobal('navigator', {
			locks: { request: (_: string, run: () => Promise<unknown>) => run() }
		});
		const registry = new ProjectRegistry();
		// Never confirmed: the page is gone.
		void offerExample(registry, storage({ isListed: () => new Promise(() => {}) }));
		await vi.waitFor(() => expect(registry.list()).toHaveLength(1));
		await offerExample(registry, storage());
		expect(registry.list()).toHaveLength(1);

		registry.remove(registry.list()[0].id);
		await offerExample(registry, storage());
		expect(registry.list()).toEqual([]);
	});

	it.each([
		['turned off', '{"exampleProject":false}', 200],
		['an older server, which answers with the page', '<!doctype html>', 200],
		['a failing proxy', '{"exampleProject":true}', 502]
	])('gives nothing: %s', async (_, body, status) => {
		answer(body, status);
		const registry = new ProjectRegistry();
		expect(await offerExample(registry, storage())).toBe(false);
		expect(registry.list()).toEqual([]);
	});

	it.each(['getItem', 'setItem'])(
		'never gives it by itself where it cannot be remembered (%s)',
		async (method) => {
			const blocked = () => {
				throw new Error('blocked');
			};
			vi.stubGlobal('localStorage', {
				getItem: () => null,
				setItem: () => {},
				[method]: blocked
			});
			const registry = new ProjectRegistry();
			expect(await offerExample(registry, storage())).toBe(true);
			expect(registry.list()).toEqual([]);
		}
	);
});

describe('addExample', () => {
	it('counts as received when the automatic copy had failed', async () => {
		const registry = new ProjectRegistry();
		await offerExample(registry, storage({ store: full }));
		const id = await addExample(registry, storage());
		await offerExample(registry, storage());
		expect(registry.list().map((p) => p.id)).toEqual([id]);
	});

	it('gives each copy ids of its own, its Diagrams included', async () => {
		const diagrams: string[] = [];
		const keep = storage({
			store: async (_, doc) => {
				diagrams.push(...new ProjectDocument(doc).diagrams().map((d) => d.id));
			}
		});
		const registry = new ProjectRegistry();
		const ids = [await addExample(registry, keep), await addExample(registry, keep)];
		expect(new Set(ids).size).toBe(2);
		expect(new Set(diagrams).size).toBe(4);
	});
});

describe('the Example project', () => {
	const project = ProjectDocument.fromFile(file);
	const [system, mcd] = project.diagrams();

	it('is read without loss, the System design diagram first', () => {
		expect(project.toFile()).toEqual(file);
		expect([system.kind, mcd.kind]).toEqual(['system', 'mcd']);
		expect(project.unreadable(system.id) + project.unreadable(mcd.id)).toBe(0);
	});

	it('has no overlapping boxes', () => {
		for (const { id } of [system, mcd]) {
			const boxes = project
				.nodes(id)
				.filter((n) => n.type !== 'zone' && n.type !== 'area')
				.map((n) => ({ x: n.x, y: n.y, ...estimatedSize(n) }));
			expect(anyOverlap(boxes)).toBe(false);
		}
	});

	it('has an MLD without warnings, its View included', () => {
		const mld = deriveMld(project.nodes(mcd.id), project.edges(mcd.id));
		expect(mld.warnings).toEqual([]);
		expect(mld.views).toHaveLength(1);
	});
});
