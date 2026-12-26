import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { ProjectDocument } from '@simple-modelisation/model/project.ts';
import { ProjectRegistry } from '../document/registry';
import { Role, rolesOf, shareWork } from './keeper';
import {
	announceReplaced,
	joinTabs,
	subscribeReplaced,
	type TabChannel,
	type TabMessage
} from './tab-channel';

/**
 * Tabs of one browser in memory: what a tab posts reaches the others, in order,
 * never itself, and copied as BroadcastChannel does. `flush` delivers. `posted`
 * lists what was posted since the last call. Locks go to the first to ask.
 */
function browser() {
	const tabs: Array<Set<(message: TabMessage) => void>> = [];
	const queue: Array<{ from: number; message: TabMessage }> = [];
	const holders = new Map<string, Array<() => void>>();
	const sent: TabMessage[] = [];
	const posted = () => sent.splice(0);
	const tab = (): TabChannel => {
		const index = tabs.push(new Set()) - 1;
		return {
			post: (message) => {
				sent.push(message);
				queue.push({ from: index, message: structuredClone(message) });
			},
			subscribe: (listener) => {
				tabs[index].add(listener);
				return () => tabs[index].delete(listener);
			},
			hold: (name, onHeld) => {
				const waiting = holders.get(name) ?? [];
				holders.set(name, waiting);
				if (waiting.push(onHeld) === 1) onHeld();
				return () => {
					const wasHeld = waiting[0] === onHeld;
					waiting.splice(waiting.indexOf(onHeld), 1);
					if (wasHeld) waiting[0]?.();
				};
			}
		};
	};
	const flush = () => {
		while (queue.length > 0) {
			const { from, message } = queue.shift()!;
			tabs.forEach((listeners, index) => {
				if (index !== from) for (const listener of [...listeners]) listener(message);
			});
		}
	};
	return { tab, flush, posted };
}

const projectIn = (doc: Y.Doc) => new ProjectDocument(doc);

describe('joinTabs', () => {
	it('passes edits between two tabs, both ways', () => {
		const { tab, flush } = browser();
		const a = new Y.Doc();
		const b = new Y.Doc();
		joinTabs('p', a, tab());
		joinTabs('p', b, tab());
		flush();

		projectIn(a).addDiagram('system', 'Back end');
		flush();
		expect(
			projectIn(b)
				.diagrams()
				.map((d) => d.name)
		).toEqual(['Back end']);

		projectIn(b).rename('Shop');
		flush();
		expect(projectIn(a).name()).toBe('Shop');
	});

	it('gives a joining tab what the others hold, and takes what it holds', () => {
		const { tab, flush } = browser();
		const a = new Y.Doc();
		projectIn(a).addDiagram('system', 'Back end');
		joinTabs('p', a, tab());
		flush();

		// b loaded from storage something a never saw.
		const b = new Y.Doc();
		projectIn(b).addDiagram('mcd', 'Orders');
		joinTabs('p', b, tab());
		flush();

		const names = (doc: Y.Doc) =>
			projectIn(doc)
				.diagrams()
				.map((d) => d.name)
				.sort();
		expect(names(a)).toEqual(['Back end', 'Orders']);
		expect(names(b)).toEqual(['Back end', 'Orders']);
	});

	it('leaves edits from other tabs out of undo', () => {
		const { tab, flush } = browser();
		const a = new Y.Doc();
		const b = new Y.Doc();
		joinTabs('p', a, tab());
		joinTabs('p', b, tab());
		const inA = projectIn(a);
		const inB = projectIn(b);
		inA.addDiagram('system', 'Mine');
		flush();
		inB.addDiagram('mcd', 'Theirs');
		flush();

		inA.undo();
		flush();
		expect(inB.diagrams().map((d) => d.name)).toEqual(['Theirs']);
	});

	it('ignores other documents, and stops both ways once left', () => {
		const { tab, flush } = browser();
		const a = new Y.Doc();
		const b = new Y.Doc();
		const other = new Y.Doc();
		const leave = joinTabs('p', a, tab());
		const tabB = tab();
		joinTabs('p', b, tabB);
		joinTabs('q', other, tabB);
		flush();

		projectIn(a).rename('Shop');
		flush();
		expect(projectIn(other).name()).toBe('');

		leave();
		projectIn(a).rename('Mine');
		projectIn(b).rename('Theirs');
		flush();
		expect(projectIn(a).name()).toBe('Mine');
		expect(projectIn(b).name()).toBe('Theirs');
	});

	it('keeps the Project list in step: a Project deleted in one tab is gone in the other', () => {
		const { tab, flush } = browser();
		const a = new ProjectRegistry();
		const b = new ProjectRegistry();
		joinTabs('projects', a.doc, tab());
		joinTabs('projects', b.doc, tab());
		const project = a.create('Shop');
		flush();
		expect(b.get(project.id)?.name).toBe('Shop');

		a.remove(project.id);
		flush();
		b.touch(project.id);
		flush();
		expect(a.get(project.id)).toBeUndefined();
		expect(b.get(project.id)).toBeUndefined();
	});

	it.each([
		['touched', (r: ProjectRegistry, id: string) => r.touch(id)],
		['renamed', (r: ProjectRegistry, id: string) => r.rename(id, 'Blog')],
		['shared', (r: ProjectRegistry, id: string) => r.setShared(id, true)]
	])('keeps a Project deleted while it is %s in another tab', (_, change) => {
		const { tab, flush } = browser();
		const a = new ProjectRegistry();
		const b = new ProjectRegistry();
		joinTabs('projects', a.doc, tab());
		joinTabs('projects', b.doc, tab());
		const { id } = a.create('Shop', 1);
		flush();
		a.remove(id);
		change(b, id);
		flush();
		expect([a.get(id), b.get(id)]).toEqual([undefined, undefined]);

		// Joined again through its Share link, it stays.
		b.create('Shop', 2, id);
		flush();
		expect(a.get(id)).toBeDefined();
	});

	it('has one tab answer a tab that joins, and none when it is in step', () => {
		const { tab, flush, posted } = browser();
		const open = (content?: Y.Doc) => {
			const doc = new Y.Doc();
			if (content) Y.applyUpdate(doc, Y.encodeStateAsUpdate(content));
			joinTabs('p', doc, tab());
			flush();
			return doc;
		};
		const a = open();
		for (let i = 0; i < 4; i++) open();
		projectIn(a).addDiagram('system', 'Back end');
		projectIn(a).deleteDiagram(projectIn(a).addDiagram('mcd', 'Gone'));
		flush();
		posted();

		open(a);
		expect(posted()).toHaveLength(1);

		const behind = open();
		// Its state, then the keeper's answer: what it misses, and the keeper's state.
		expect(posted().map((m) => m.kind)).toEqual(['state', 'update', 'state']);
		expect(projectIn(behind).diagrams()).toHaveLength(1);
	});

	it('catches up the tabs that joined while there was no keeper', () => {
		const { tab, flush } = browser();
		const [a, b, c] = [new Y.Doc(), new Y.Doc(), new Y.Doc()];
		const leaveA = joinTabs('p', a, tab());
		joinTabs('p', b, tab());
		flush();
		projectIn(b).rename('Shop');
		flush();
		joinTabs('p', c, tab());
		leaveA();
		flush();
		expect(projectIn(c).name()).toBe('Shop');
	});

	it.each([true, false])('works beside a tab of the former version (first: %s)', (first) => {
		const { tab, flush, posted } = browser();
		const old = new Y.Doc();
		projectIn(old).addDiagram('mcd', 'Old');
		const joinOld = () => {
			const channel = tab();
			channel.subscribe((m) => {
				if (m.kind === 'update') Y.applyUpdate(old, m.update, 'tabs');
				if (m.kind !== 'state') return;
				channel.post({ kind: 'update', name: 'p', update: Y.encodeStateAsUpdate(old, m.vector) });
				const vector = Y.encodeStateVector(old);
				if (!m.reply) channel.post({ kind: 'state', name: 'p', vector, reply: true });
			});
			const vector = Y.encodeStateVector(old);
			channel.post({ kind: 'state', name: 'p', vector, reply: false });
			flush();
		};
		if (first) joinOld();
		const docs = [new Y.Doc(), new Y.Doc()];
		projectIn(docs[0]).addDiagram('system', 'New');
		for (const doc of docs) {
			joinTabs('p', doc, tab());
			flush();
		}
		if (!first) joinOld();
		for (const doc of [old, ...docs]) expect(projectIn(doc).diagrams()).toHaveLength(2);
		expect(posted().length).toBeLessThan(20);
	});

	it('does nothing without a channel', () => {
		const doc = new Y.Doc();
		const leave = joinTabs('p', doc, null);
		projectIn(doc).rename('Shop');
		leave();
		expect(projectIn(doc).name()).toBe('Shop');
	});
});

describe('shareWork', () => {
	/** A tab that stores what it is in charge of in `stored`, which all share. */
	function openTab(channel: TabChannel, stored: Y.Doc) {
		const doc = new Y.Doc();
		const leave = joinTabs('p', doc, channel);
		let writes = 0;
		const write = (update: Uint8Array) => {
			writes++;
			Y.applyUpdate(stored, update);
		};
		const { handle, stop } = shareWork(rolesOf(doc)?.keeper, 'stored', write, () =>
			write(Y.encodeStateAsUpdate(doc))
		);
		doc.on('update', handle);
		return {
			doc,
			writes: () => writes,
			/** Its writes fail from now on, as those of a page going away. */
			dies: () => doc.off('update', handle),
			close: () => {
				leave();
				stop();
				doc.off('update', handle);
			}
		};
	}

	it('leaves an edit to its own tab and the keeper', () => {
		const { tab, flush } = browser();
		const stored = new Y.Doc();
		const tabs = Array.from({ length: 4 }, () => openTab(tab(), stored));
		flush();
		projectIn(tabs[2].doc).rename('Shop');
		flush();
		expect(tabs.map((t) => t.writes())).toEqual([1, 0, 1, 0]);
		projectIn(tabs[0].doc).rename('Blog');
		flush();
		expect(tabs.map((t) => t.writes())).toEqual([2, 0, 1, 0]);
	});

	it('loses nothing when a tab goes away before its edit is stored', () => {
		const { tab, flush } = browser();
		const stored = new Y.Doc();
		const [keeper, b, c] = Array.from({ length: 3 }, () => openTab(tab(), stored));
		flush();
		// Not the keeper: the keeper stores its edit.
		c.dies();
		projectIn(c.doc).addDiagram('mcd', 'From c');
		flush();
		c.close();
		expect(projectIn(stored).diagrams()).toHaveLength(1);

		// The keeper: the next one stores what it had left to it.
		keeper.dies();
		projectIn(keeper.doc).addDiagram('mcd', 'From the keeper');
		flush();
		expect(projectIn(stored).diagrams()).toHaveLength(1);
		keeper.close();
		flush();
		expect(b.writes()).toBe(1);
		expect(projectIn(stored).diagrams()).toHaveLength(2);
	});

	it('passes the role on when its tab lets go, and back only after the others', () => {
		const { tab } = browser();
		const [a, b] = [tab(), tab()].map((t) => new Role((onHeld) => t.hold('sender', onHeld)));
		let caughtUp = 0;
		b.onTaken(() => {
			caughtUp++;
			throw new Error('a failure stays here');
		});
		b.onTaken(() => caughtUp++);
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		a.ask();
		b.ask();
		b.ask();
		expect([a.holds(), b.holds()]).toEqual([true, false]);
		// As when its connection to the server drops, then comes back.
		a.letGo();
		a.ask();
		expect([a.holds(), b.holds()]).toEqual([false, true]);
		expect(caughtUp).toBe(2);
		expect(logged).toHaveBeenCalledOnce();
		logged.mockRestore();
		b.letGo();
		expect([a.holds(), b.holds()]).toEqual([true, false]);
	});

	it('handles every update of a document no tab shares, but its own', () => {
		const doc = new Y.Doc();
		let writes = 0;
		const { handle } = shareWork(
			undefined,
			'server',
			() => writes++,
			() => {}
		);
		doc.on('update', handle);
		const other = new Y.Doc();
		projectIn(other).rename('Shop');
		Y.applyUpdate(doc, Y.encodeStateAsUpdate(other), 'elsewhere');
		expect(writes).toBe(1);
		projectIn(other).rename('Blog');
		Y.applyUpdate(doc, Y.encodeStateAsUpdate(other), 'server');
		expect(writes).toBe(1);
	});
});

describe('announceReplaced', () => {
	it('tells the other tabs which Local copy replaces a Project', () => {
		const { tab, flush } = browser();
		const a = tab();
		const b = tab();
		const copies: string[] = [];
		subscribeReplaced('shared', (copyId) => copies.push(copyId), b);
		subscribeReplaced('other', () => copies.push('wrong'), b);
		announceReplaced('shared', 'copy', a);
		flush();
		expect(copies).toEqual(['copy']);
	});
});
