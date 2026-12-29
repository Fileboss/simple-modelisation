import * as Y from 'yjs';

export type ProjectSummary = {
	id: string;
	name: string;
	createdAt: number;
	updatedAt: number;
	/** A Shared Project syncs with the server; a Local Project stays in this browser. */
	shared: boolean;
};

type Removed = { project: ProjectSummary; onRemovedAgain?: (project: ProjectSummary) => void };

export const DEFAULT_PROJECT_NAME = 'Untitled project';

/**
 * The list of Projects, kept in its own Yjs document so it persists and,
 * later, syncs the same way as the Projects themselves (ADR 0001).
 */
export class ProjectRegistry {
	readonly doc: Y.Doc;
	private readonly projects: Y.Map<ProjectSummary>;
	/** The entries deleted here, by Project id. */
	private readonly removed = new Map<string, Removed>();

	constructor(doc: Y.Doc = new Y.Doc()) {
		this.doc = doc;
		this.projects = doc.getMap('projects');
		// Yjs keeps an entry changed in another tab while it was deleted here: its
		// document is gone, so it is deleted again.
		this.projects.observe(({ keysChanged }) => {
			for (const id of keysChanged) {
				const removed = this.removed.get(id);
				const project = this.projects.get(id);
				if (!removed || !project || !isSameEntry(project, removed.project)) continue;
				this.projects.delete(id);
				removed.onRemovedAgain?.(project);
			}
		});
	}

	/** Most recently updated first. */
	list(): ProjectSummary[] {
		return [...this.projects.values()].map(withDefaults).sort((a, b) => b.updatedAt - a.updatedAt);
	}

	get(id: string): ProjectSummary | undefined {
		const project = this.projects.get(id);
		return project && withDefaults(project);
	}

	create(
		name: string = DEFAULT_PROJECT_NAME,
		now: number = Date.now(),
		id: string = crypto.randomUUID()
	): ProjectSummary {
		const project = {
			id,
			name: cleanName(name),
			createdAt: now,
			updatedAt: now,
			shared: false
		};
		this.projects.set(project.id, project);
		return project;
	}

	/** Lists a Local copy of a Project under `copyId`, with its name and creation date. */
	addLocalCopy(id: string, copyId: string, now: number = Date.now()): ProjectSummary {
		const copy = { ...this.require(id), id: copyId, updatedAt: now, shared: false };
		this.projects.set(copyId, copy);
		return copy;
	}

	rename(id: string, name: string, now: number = Date.now()): void {
		const project = this.require(id);
		if (project.name === cleanName(name)) return;
		this.projects.set(id, { ...project, name: cleanName(name), updatedAt: now });
	}

	setShared(id: string, shared: boolean): void {
		this.projects.set(id, { ...this.require(id), shared });
	}

	/** Marks a Project as just edited, so it moves to the top of the list. */
	touch(id: string, now: number = Date.now()): void {
		const project = this.projects.get(id);
		if (project) this.projects.set(id, { ...project, updatedAt: now });
	}

	/** `onRemovedAgain`: called with the entry another tab's edit brought back, deleted again. */
	remove(id: string, onRemovedAgain?: (project: ProjectSummary) => void): void {
		const project = this.projects.get(id);
		if (project) this.removed.set(id, { project, onRemovedAgain });
		this.projects.delete(id);
	}

	subscribe(listener: () => void): () => void {
		this.projects.observe(listener);
		return () => this.projects.unobserve(listener);
	}

	private require(id: string): ProjectSummary {
		const project = this.projects.get(id);
		if (!project) throw new Error(`Unknown project ${id}`);
		return project;
	}
}

/**
 * Whether two entries of a Project are one, edited meanwhile or not: a Project
 * listed again under its id (joined through its Share link) has a new creation date.
 */
export const isSameEntry = (a: ProjectSummary, b: ProjectSummary): boolean =>
	a.id === b.id && a.createdAt === b.createdAt;

/** Entries written before a field existed get its default. */
function withDefaults(project: ProjectSummary): ProjectSummary {
	return { ...project, shared: project.shared ?? false };
}

function cleanName(name: string): string {
	return name.trim() || DEFAULT_PROJECT_NAME;
}
