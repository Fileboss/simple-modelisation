import type * as Y from 'yjs';

/** Waits for a lock among the tabs, and calls `onHeld` once held; returns how to let go. */
export type Hold = (name: string, onHeld: () => void) => () => void;

/**
 * Work one tab does for all: storing everyone's edits, or sending them to the
 * server. A tab always does it for its own edits, so that an edit survives
 * either tab without every tab doing the work of all.
 */
export class Role {
	private held = false;
	private release: (() => void) | undefined;
	private readonly listeners = new Set<() => void>();
	private readonly hold: (onHeld: () => void) => () => void;

	constructor(hold: (onHeld: () => void) => () => void) {
		this.hold = hold;
	}

	/** Whether this tab has the role now. */
	holds(): boolean {
		return this.held;
	}

	/** Takes the role, now or when the tab that has it lets go or closes. */
	ask(): void {
		if (this.release) return;
		let current = true;
		const release = this.hold(() => {
			if (!current || this.held) return;
			this.held = true;
			for (const listener of [...this.listeners]) {
				try {
					listener();
				} catch (error) {
					console.error('Edits from other tabs could not be caught up', error);
				}
			}
		});
		this.release = () => {
			current = false;
			release();
		};
	}

	letGo(): void {
		const release = this.release;
		this.release = undefined;
		this.held = false;
		release?.();
	}

	/** Calls `listener` whenever this tab takes the role. */
	onTaken(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}
}

/** The roles of a document the tabs share: its keeper stores and answers, its sender syncs. */
export type Roles = { keeper: Role; sender: Role };

const rolesByDoc = new WeakMap<Y.Doc, Roles>();

/** The roles of `doc`; undefined when no other tab shares it. */
export const rolesOf = (doc: Y.Doc): Roles | undefined => rolesByDoc.get(doc);

/** Gives `doc`, stored under `name`, its roles among the tabs; the caller asks for them. */
export function giveRoles(doc: Y.Doc, name: string, hold: Hold): Roles {
	const roles = {
		keeper: new Role((onHeld) => hold(`keeper:${name}`, onHeld)),
		sender: new Role((onHeld) => hold(`sender:${name}`, onHeld))
	};
	rolesByDoc.set(doc, roles);
	return roles;
}

type UpdateHandler = (update: Uint8Array, origin: unknown) => void;

/**
 * Leaves out of `handle` (storing or sending an update) what the tab with the
 * `role` takes care of. An update skipped may still be lost with that tab, and
 * later ones build on it: `catchUp` must then handle the whole document, once
 * this tab takes the role. Updates of origin `own` came from where `handle`
 * puts them. Without a role, all the others are handled.
 */
export function shareWork(
	role: Role | undefined,
	own: unknown,
	handle: UpdateHandler,
	catchUp: () => void
): {
	handle: (update: Uint8Array, origin: unknown, doc: Y.Doc, transaction: Y.Transaction) => void;
	stop: () => void;
} {
	let skipped = false;
	const stop = role?.onTaken(() => {
		if (!skipped) return;
		skipped = false;
		catchUp();
	});
	return {
		handle: (update, origin, _doc, transaction) => {
			if (origin === own) return;
			// Local: made in this tab, not applied from another tab, the server or the storage.
			if (!role || role.holds() || transaction.local) handle(update, origin);
			else skipped = true;
		},
		stop: () => stop?.()
	};
}
