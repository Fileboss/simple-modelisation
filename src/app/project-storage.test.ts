import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { ProjectRegistry } from '../document/registry';
import { recordedDeletions } from '../storage/deletion-records';
import { forgetProject, outsideDeletions, resumeDeletions } from './project-storage';

/**
 * A browser holding the Projects Shop and Other. `load` opens a page on the
 * stored list. A page that `dies` gets nothing more stored and nothing finished,
 * as when it reloads: its storage never answers.
 */
function browser() {
	const list = new Y.Doc();
	const documents = new Set<string>();
	const seed = new ProjectRegistry(list);
	const [shop, other] = ['Shop', 'Other'].map((name) => seed.create(name, 1000).id);
	documents.add(shop).add(other);
	const load = ({ dies = false, full = false } = {}) => {
		const registry = new ProjectRegistry();
		Y.applyUpdate(registry.doc, Y.encodeStateAsUpdate(list));
		if (!dies && !full) registry.doc.on('update', (update) => Y.applyUpdate(list, update));
		const storage = {
			listed: async (id: string) =>
				dies ? new Promise<never>(() => {}) : new ProjectRegistry(list).get(id),
			remove: async (id: string) => void documents.delete(id)
		};
		return { registry, storage };
	};
	const listed = () => new ProjectRegistry(list).list().map((p) => p.id);
	return { shop, other, load, listed, documents };
}

const ids = (registry: ProjectRegistry) => registry.list().map((p) => p.id);

beforeEach(() => {
	const kept = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		get length() {
			return kept.size;
		},
		key: (i: number) => [...kept.keys()][i] ?? null,
		getItem: (key: string) => kept.get(key) ?? null,
		setItem: (key: string, value: string) => void kept.set(key, value),
		removeItem: (key: string) => void kept.delete(key)
	});
	// A page that died released its lock; here it would be held for good.
	let last = Promise.resolve();
	vi.stubGlobal('navigator', {
		locks: {
			request: (_: string, run: () => Promise<void>) => {
				const turn = last.then(run);
				last = Promise.race([turn, new Promise<void>((r) => setTimeout(r, 20))]);
				return turn;
			}
		}
	});
	return () => void vi.unstubAllGlobals();
});

describe('deleting a Project', () => {
	it('drops its list entry at once, then its document, and leaves no record', async () => {
		const { shop, other, load, listed, documents } = browser();
		const { registry, storage } = load();
		const deleting = forgetProject(registry, shop, storage);
		expect(ids(registry)).toEqual([other]);
		await deleting;
		expect(listed()).toEqual([other]);
		expect([...documents]).toEqual([other]);
		expect(recordedDeletions()).toEqual([]);
	});

	it('is finished at the next load, in every tab, when the page went away before it was stored', async () => {
		const { shop, other, load, listed, documents } = browser();
		const dying = load({ dies: true });
		void forgetProject(dying.registry, shop, dying.storage);
		expect(listed()).toContain(shop);

		const tabs = [load(), load()];
		const resuming = tabs.map(({ registry, storage }) => resumeDeletions(registry, storage));
		// Before the list shows.
		for (const { registry } of tabs) expect(ids(registry)).toEqual([other]);
		await Promise.all(resuming);
		expect(listed()).toEqual([other]);
		expect([...documents]).toEqual([other]);
		expect(recordedDeletions()).toEqual([]);
	});

	it('keeps the document while the stored list still has the Project, and tries again', async () => {
		const { shop, other, load, documents } = browser();
		const full = load({ full: true });
		await forgetProject(full.registry, shop, full.storage);
		expect(documents).toContain(shop);

		const { registry, storage } = load();
		await resumeDeletions(registry, storage);
		expect(ids(registry)).toEqual([other]);
		expect(documents).not.toContain(shop);
	});

	it.each([
		[
			'joined again through its Share link',
			(r: ProjectRegistry, id: string) => {
				r.remove(id);
				r.setShared(r.create('Shop', 3000, id).id, true);
			}
		],
		['edited in another tab meanwhile', (r: ProjectRegistry, id: string) => r.touch(id, 3000)]
	])('does not delete a Project %s', async (_, listAgain) => {
		const { shop, load, listed, documents } = browser();
		const dying = load({ dies: true });
		void forgetProject(dying.registry, shop, dying.storage);
		listAgain(load().registry, shop);

		const { registry, storage } = load();
		await resumeDeletions(registry, storage);
		expect(ids(registry)).toContain(shop);
		expect(listed()).toContain(shop);
		expect(documents).toContain(shop);
		expect(recordedDeletions()).toEqual([]);
	});

	it('waits for a Project being joined again, and leaves it its document', async () => {
		const { shop, load, documents } = browser();
		const tab = load();
		const joining = outsideDeletions(async () => {
			documents.add(shop);
			await new Promise((r) => setTimeout(r, 5));
			tab.registry.create('Shop', 3000, shop);
		});
		await Promise.all([forgetProject(tab.registry, shop, tab.storage), joining]);
		expect(documents).toContain(shop);
	});

	it('works as well where localStorage is blocked, but for a page that goes away', async () => {
		const blocked = () => {
			throw new Error('blocked');
		};
		vi.stubGlobal('localStorage', {
			get length() {
				return blocked();
			},
			getItem: blocked,
			setItem: blocked
		});
		const { shop, other, load, listed, documents } = browser();
		const { registry, storage } = load();
		await resumeDeletions(registry, storage);
		await forgetProject(registry, shop, storage);
		expect(listed()).toEqual([other]);
		expect([...documents]).toEqual([other]);
	});
});
