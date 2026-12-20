import type * as Y from 'yjs';
import { ProjectDocument } from '@simple-modelisation/model/project.ts';
import { CONFIG_PATH, type ServerConfig } from '../../server/src/protocol.ts';
import type { ProjectRegistry } from '../document/registry';
import { deleteProjectDoc, storeCopy, storedInList } from '../storage/persistence';

/**
 * What this browser remembers of the Example project: GIVEN once it has received it
 * (deleted, it does not come back), or the id of the copy being given.
 */
const MEMORY_KEY = 'simple-modelisation:example';
const GIVEN = 'given';
const LOCK = 'simple-modelisation:example';

/** Where copies go; a stand-in in tests. */
export type ExampleStorage = {
	store: (id: string, doc: Y.Doc) => Promise<void>;
	isListed: (id: string) => Promise<boolean>;
	remove: (id: string) => Promise<void>;
};
const browserStorage: ExampleStorage = {
	store: storeCopy,
	isListed: async (id) => (await storedInList(id)) !== undefined,
	remove: deleteProjectDoc
};

/** Stores and lists a new copy of the Example project, with ids of its own; returns its id. */
export async function addExample(
	registry: ProjectRegistry,
	storage: ExampleStorage = browserStorage
): Promise<string> {
	// One tab at a time, here and below: two opened together give one copy.
	return navigator.locks.request(LOCK, async () => {
		const id = crypto.randomUUID();
		await addCopy(registry, id, storage);
		try {
			localStorage.setItem(MEMORY_KEY, GIVEN);
		} catch {
			// Never given by itself either where it cannot be remembered.
		}
		return id;
	});
}

/**
 * Whether this deployment offers the Example project. If it does, a browser that
 * never received it has its copy by the time this resolves. A failure (no answer,
 * a full storage) is left for the next visit.
 */
export async function offerExample(
	registry: ProjectRegistry,
	storage: ExampleStorage = browserStorage
): Promise<boolean> {
	if (!(await isOffered())) return false;
	try {
		await navigator.locks.request(LOCK, async () => {
			const memory = localStorage.getItem(MEMORY_KEY);
			if (memory === GIVEN) return;
			// An id: the page closed, or failed, while giving that copy. Listed, it was received.
			if (memory === null || !registry.get(memory)) {
				const id = crypto.randomUUID();
				// First, so that a browser that cannot remember it is not given one at each visit.
				localStorage.setItem(MEMORY_KEY, id);
				await addCopy(registry, id, storage);
			}
			localStorage.setItem(MEMORY_KEY, GIVEN);
		});
	} catch (error) {
		console.error('The Example project could not be added', error);
	}
	return true;
}

/** Resolves once the copy and its entry in the list are stored; a failure leaves neither. */
async function addCopy(
	registry: ProjectRegistry,
	id: string,
	storage: ExampleStorage
): Promise<void> {
	const { default: file } = await import('./example-project.json');
	// Preferences are kept by Diagram id: a new copy must not take a former one's.
	const diagrams = file.diagrams.map((d) => ({ ...d, id: crypto.randomUUID() }));
	const project = ProjectDocument.fromFile({ ...file, diagrams });
	await storage.store(id, project.doc);
	registry.create(project.name(), Date.now(), id);
	if (await storage.isListed(id)) return;
	registry.remove(id);
	await storage.remove(id);
	throw new Error('The project list could not be stored');
}

/** An older server answers with the app's page, which is not JSON: not offered. */
async function isOffered(): Promise<boolean> {
	try {
		const response = await fetch(CONFIG_PATH);
		const config = (await response.json()) as Partial<ServerConfig> | null;
		return response.ok && config?.exampleProject === true;
	} catch {
		return false;
	}
}
