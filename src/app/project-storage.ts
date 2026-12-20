import type { ProjectRegistry, ProjectSummary } from '../document/registry';
import {
	clearDeletion,
	isDeleted,
	recordDeletion,
	recordedDeletions,
	type Deletion
} from '../storage/deletion-records';
import { deleteProjectDoc, storeCopy, storedInList } from '../storage/persistence';
import type * as Y from 'yjs';

/** What deleting and copying need of the browser's storage; a stand-in in tests. */
export type ProjectStorage = {
	/** Stores a Project's document under a new id; resolves once it is stored. */
	store: (id: string, doc: Y.Doc) => Promise<void>;
	/** The Project's entry in the stored list, read after the writes already asked for. */
	listed: (id: string) => Promise<ProjectSummary | undefined>;
	/** Deletes the Project's stored document. */
	remove: (id: string) => Promise<void>;
};
const browserStorage: ProjectStorage = {
	store: storeCopy,
	listed: storedInList,
	remove: deleteProjectDoc
};

const LOCK = 'simple-modelisation:deletions';

/**
 * Runs `run` while no tab is deleting this Project's stored document: joined
 * again, it must not lose the document just stored to the end of its former
 * deletion. One lock per Project: one whose storage does not answer holds up no other.
 */
export async function outsideDeletions(id: string, run: () => Promise<void>): Promise<void> {
	// Browsers have locks on secure origins only.
	if (!('locks' in navigator)) return run();
	await navigator.locks.request(`${LOCK}:${id}`, run);
}

/**
 * Drops a Project from this browser: its list entry at once, then its stored
 * document. Recorded first, so that the next load finishes it if this page goes
 * away before (`resumeDeletions`).
 */
export async function forgetProject(
	registry: ProjectRegistry,
	id: string,
	storage = browserStorage
): Promise<void> {
	const project = registry.get(id);
	if (!project) return;
	recordDeletion(project);
	registry.remove(id);
	await finishDeletion(project, storage);
}

/**
 * Finishes the deletions a former page did not see stored: on return, before
 * the first await, the Projects have left the list just loaded.
 */
export async function resumeDeletions(
	registry: ProjectRegistry,
	storage = browserStorage
): Promise<void> {
	const deletions = recordedDeletions();
	for (const deletion of deletions) {
		const project = registry.get(deletion.id);
		if (project && isDeleted(project, deletion)) registry.remove(deletion.id);
	}
	await Promise.all(deletions.map((deletion) => finishDeletion(deletion, storage)));
}

/**
 * Deletes the document of a Project removed from the list, once the stored list
 * no longer has it: a Project still listed must never lose its content.
 */
async function finishDeletion(deletion: Deletion, storage: ProjectStorage): Promise<void> {
	try {
		await outsideDeletions(deletion.id, async () => {
			const listed = await storage.listed(deletion.id);
			// Its removal could not be stored (a full quota): left to the next load, record and document.
			if (listed && isDeleted(listed, deletion)) return;
			// Another entry is the Project listed again since: it keeps its document.
			if (!listed) await storage.remove(deletion.id);
			clearDeletion(deletion);
		});
	} catch (error) {
		console.error('A deleted Project could not be removed from storage', error);
	}
}

/**
 * Stores and lists a Local copy of a Project under a new id, which it returns
 * once both are stored: the original is dropped next, and the copy must not be
 * missing from the list by then. A failure leaves neither.
 */
export async function makeLocalCopy(
	registry: ProjectRegistry,
	id: string,
	doc: Y.Doc,
	storage = browserStorage
): Promise<string> {
	const copyId = crypto.randomUUID();
	await storage.store(copyId, doc);
	registry.addLocalCopy(id, copyId);
	if (await storage.listed(copyId)) return copyId;
	registry.remove(copyId);
	await storage.remove(copyId);
	throw new Error('The project list could not be stored');
}
