import type { ProjectSummary } from '../document/registry';

/**
 * The Projects deleted in this browser whose deletion is not known to be stored
 * yet. IndexedDB writes in the background, and a page that reloads or closes
 * drops what it had not written; localStorage is written at once, so the next
 * load finds the record and finishes the deletion. One key per Project: tabs
 * never overwrite each other's. Blocked storage records nothing.
 */
const PREFIX = 'simple-modelisation:deleted:';

/**
 * The list entry deleted, as recorded: told by its `updatedAt` from one listed
 * since under the same id (joined again through its Share link, or edited in
 * another tab meanwhile), which the record must not delete.
 */
export type Deletion = { id: string; updatedAt: number };

export const isDeleted = (project: ProjectSummary, { updatedAt }: Deletion): boolean =>
	project.updatedAt === updatedAt;

export function recordDeletion({ id, updatedAt }: Deletion): void {
	try {
		localStorage.setItem(PREFIX + id, String(updatedAt));
	} catch {
		// Blocked or full: the deletion is only lost if the page goes away before it is stored.
	}
}

export function recordedDeletions(): Deletion[] {
	try {
		return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '')
			.filter((key) => key.startsWith(PREFIX))
			.map((key) => ({
				id: key.slice(PREFIX.length),
				updatedAt: Number(localStorage.getItem(key))
			}));
	} catch {
		return [];
	}
}

/** Forgets a finished deletion, unless a later one of the same Project took its place. */
export function clearDeletion({ id, updatedAt }: Deletion): void {
	try {
		if (localStorage.getItem(PREFIX + id) === String(updatedAt)) {
			localStorage.removeItem(PREFIX + id);
		}
	} catch {
		// Blocked: nothing was recorded.
	}
}
