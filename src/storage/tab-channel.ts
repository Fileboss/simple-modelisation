import * as Y from 'yjs';
import { giveRoles, type Hold } from './keeper';

/**
 * What the tabs of this browser tell each other. `state`: a tab holding the
 * document `name` (`from`, its Yjs client id) gives its state vector and what it
 * knows deleted (`known`, an update without content), to be sent what it misses;
 * by the keeper only, unless `all` or when it answers another tab's (`reply`).
 * `update`: a Yjs update to `name`. Both are for the tab `to`, or for all.
 * `replaced`: the Project `id` is replaced by its Local copy `copyId` (stopping
 * sharing); never stored. A tab still on the former version sends `state`
 * without `from`, `known` and `all`, and reads `update` whoever it is for.
 */
export type TabMessage =
	| {
			kind: 'state';
			name: string;
			vector: Uint8Array;
			reply: boolean;
			from?: number;
			to?: number;
			known?: Uint8Array;
			all?: boolean;
	  }
	| { kind: 'update'; name: string; update: Uint8Array; to?: number }
	| { kind: 'replaced'; id: string; copyId: string };

/** A channel to the other tabs: what is posted reaches them, never this tab. */
export type TabChannel = {
	post: (message: TabMessage) => void;
	subscribe: (listener: (message: TabMessage) => void) => () => void;
	/**
	 * Calls `onHeld` once this tab is the only one holding `name`: at once, or when
	 * the tabs before it let go or close. The returned function lets go.
	 */
	hold: Hold;
};

/** Transaction origin of the updates received from other tabs. */
export const FROM_TABS = Symbol('from other tabs');

const CHANNEL_NAME = 'simple-modelisation:tabs';
let browserChannel: TabChannel | null | undefined;

/** The browser's channel between tabs, one per tab; null without BroadcastChannel. */
export function tabChannel(): TabChannel | null {
	if (browserChannel !== undefined) return browserChannel;
	if (typeof BroadcastChannel === 'undefined') return (browserChannel = null);
	const channel = new BroadcastChannel(CHANNEL_NAME);
	const listeners = new Set<(message: TabMessage) => void>();
	channel.onmessage = (event: MessageEvent<TabMessage>) => {
		for (const listener of [...listeners]) listener(event.data);
	};
	return (browserChannel = {
		post: (message) => channel.postMessage(message),
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		hold: holdLock
	});
}

/** Browsers have locks on secure origins only: without them every tab holds every name. */
function holdLock(name: string, onHeld: () => void): () => void {
	if (!('locks' in navigator)) {
		onHeld();
		return () => {};
	}
	const waiting = new AbortController();
	let left = false;
	let release = () => {};
	navigator.locks
		.request(`simple-modelisation:${name}`, { signal: waiting.signal }, () => {
			if (left) return;
			onHeld();
			return new Promise<void>((resolve) => (release = resolve));
		})
		.catch(() => {
			// Left while waiting; or locks refused, which is as having none.
			if (!left) onHeld();
		});
	return () => {
		left = true;
		waiting.abort();
		release();
	};
}

/** An update that brings nothing. */
const NOTHING = new Uint8Array(2);

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
	a.length === b.length && a.every((byte, i) => byte === b[i]);

/**
 * Keeps `doc` in step with the copies of the document `name` other tabs hold,
 * until the returned function is called: its updates go to them, theirs come in
 * with the origin FROM_TABS (undo does not track them), and on joining it gets
 * what they hold that it does not, and gives them what it holds. Of these tabs,
 * one is its keeper, and one sends to the server (`rolesOf`).
 */
export function joinTabs(
	name: string,
	doc: Y.Doc,
	channel: TabChannel | null = tabChannel()
): () => void {
	if (!channel) return () => {};
	const me = doc.clientID;
	const { keeper, sender } = giveRoles(doc, name, channel.hold);

	const send = (update: Uint8Array, origin: unknown) => {
		if (origin !== FROM_TABS) channel.post({ kind: 'update', name, update });
	};
	const sendState = (to: { reply: boolean; to?: number; all?: boolean }) => {
		const vector = Y.encodeStateVector(doc);
		const known = Y.encodeStateAsUpdate(doc, vector);
		channel.post({ kind: 'state', name, vector, known, from: me, ...to });
	};
	const receive = (message: TabMessage) => {
		if (message.kind === 'replaced' || message.name !== name) return;
		if (message.to !== undefined && message.to !== me) return;
		if (message.kind === 'update') {
			Y.applyUpdate(doc, message.update, FROM_TABS);
			return;
		}
		const { vector, known = NOTHING, from, reply, all } = message;
		if (!reply && !all && !keeper.holds()) return;
		const missing = Y.encodeStateAsUpdate(doc, vector);
		const hasAll = sameBytes(missing, known);
		// Only a tab that joins is alone to miss it: what it brings, or what a new
		// keeper lacks, others may lack too.
		const to = reply || all ? undefined : from;
		if (!hasAll) channel.post({ kind: 'update', name, update: missing, to });
		if (!reply && !(hasAll && sameBytes(vector, Y.encodeStateVector(doc)))) {
			sendState({ reply: true, to: from });
		}
	};

	const unsubscribe = channel.subscribe(receive);
	doc.on('update', send);
	keeper.ask();
	sendState({ reply: false, all: keeper.holds() });
	// While there was no keeper, nobody answered the tabs that joined.
	keeper.onTaken(() => sendState({ reply: false, all: true }));
	return () => {
		unsubscribe();
		doc.off('update', send);
		keeper.letGo();
		sender.letGo();
	};
}

/** Tells the other tabs that the Project `id` is replaced by its Local copy `copyId`. */
export function announceReplaced(
	id: string,
	copyId: string,
	channel: TabChannel | null = tabChannel()
): void {
	channel?.post({ kind: 'replaced', id, copyId });
}

/** Calls `listener` with the Local copy's id when another tab replaces the Project `id`. */
export function subscribeReplaced(
	id: string,
	listener: (copyId: string) => void,
	channel: TabChannel | null = tabChannel()
): () => void {
	if (!channel) return () => {};
	return channel.subscribe((message) => {
		if (message.kind === 'replaced' && message.id === id) listener(message.copyId);
	});
}
