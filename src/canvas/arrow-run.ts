/** Presses further apart than this, in ms, are two moves, undone one by one: as Yjs groups edits. */
const PAUSE = 500;

/**
 * Arrow presses close together on the same selection: one undo step, like a drag. What moves
 * is settled at the first press, as at the start of a drag: a Zone does not pick up what it
 * passes over.
 */
export class ArrowRun {
	#last: { at: number; selection: string; moving: ReadonlySet<string> } | null = null;

	/** What a press moves; `isNew` when it starts another run, `settle` then saying what moves. */
	press(
		at: number,
		selection: string,
		settle: () => ReadonlySet<string>
	): { moving: ReadonlySet<string>; isNew: boolean } {
		const last = this.#last;
		const isNew = !last || at - last.at > PAUSE || last.selection !== selection;
		const moving = isNew ? settle() : last.moving;
		this.#last = { at, selection, moving };
		return { moving, isNew };
	}

	/** Something else changed the Project: the next press starts afresh. */
	end() {
		this.#last = null;
	}
}
