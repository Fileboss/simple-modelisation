import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EditableText } from '../canvas/EditableText';
import { ProjectDocument } from '@simple-modelisation/model/project.ts';
import type { ProjectSummary } from '../document/registry';
import { renameStoredProject, saveProjectDoc } from '../storage/persistence';
import { useDocumentTitle } from '../ui/document-title';
import { strings } from '../ui/strings';
import { addExample, offerExample } from './example-project';
import { forgetProject } from './project-storage';
import { useProjects, useRegistry } from './registry-context';

/** The date and time of a change, in the browser's language, without seconds. */
const updatedFormat = new Intl.DateTimeFormat(undefined, {
	dateStyle: 'medium',
	timeStyle: 'short'
});

export function HomePage() {
	const registry = useRegistry();
	const projects = useProjects();
	const navigate = useNavigate();
	const fileInput = useRef<HTMLInputElement>(null);
	const [importError, setImportError] = useState<string | null>(null);
	const exampleOffered = useExampleOffered();
	useDocumentTitle(strings.home.title);

	const create = () => {
		const project = registry.create();
		void navigate(`/p/${project.id}`);
	};

	const importFile = async (file: File) => {
		setImportError(null);
		try {
			const project = ProjectDocument.fromFile(JSON.parse(await file.text()));
			// Store the content first, so a failed save leaves no empty Project behind.
			const id = crypto.randomUUID();
			await saveProjectDoc(id, project.doc);
			registry.create(project.name(), Date.now(), id);
			void navigate(`/p/${id}`);
		} catch (error) {
			setImportError(error instanceof Error ? error.message : String(error));
		}
	};

	return (
		<main className="home">
			<div className="home-brand">
				<img src="/favicon.svg" alt="" width="36" height="36" />
				<div>
					<p className="home-name" translate="no">
						{strings.appName}
					</p>
					<p className="home-tagline">{strings.home.tagline}</p>
				</div>
			</div>
			<header className="home-header">
				<h1>{strings.home.title}</h1>
				<div className="home-actions">
					<button onClick={() => fileInput.current?.click()}>{strings.home.importProject}</button>
					<button className="primary" onClick={create}>
						{strings.home.newProject}
					</button>
				</div>
				<input
					ref={fileInput}
					type="file"
					accept="application/json,.json"
					hidden
					onChange={(e) => {
						const file = e.currentTarget.files?.[0];
						e.currentTarget.value = '';
						if (file) void importFile(file);
					}}
				/>
			</header>
			{importError && (
				<p className="error" role="alert">
					{strings.home.importFailed} {importError}
					<br />
					{strings.home.importHint(strings.project.export, strings.project.exportProject)}
				</p>
			)}
			{projects.length === 0 ? (
				<div className="status">
					<p>{strings.home.empty}</p>
					{exampleOffered && <ExampleButton />}
				</div>
			) : (
				<ul className="project-list">
					{projects.map((project) => (
						<ProjectRow key={project.id} project={project} />
					))}
				</ul>
			)}
		</main>
	);
}

/** Whether the Example project is offered here, once a browser new to it has received it. */
function useExampleOffered(): boolean {
	const registry = useRegistry();
	const [offered, setOffered] = useState(false);
	useEffect(() => {
		let left = false;
		void offerExample(registry).then((result) => {
			if (!left) setOffered(result);
		});
		return () => {
			left = true;
		};
	}, [registry]);
	return offered;
}

/** Adds the Example project again, and opens it. */
function ExampleButton() {
	const registry = useRegistry();
	const navigate = useNavigate();
	const [adding, setAdding] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const add = async () => {
		setAdding(true);
		setError(null);
		try {
			void navigate(`/p/${await addExample(registry)}`);
		} catch (error) {
			setError(error instanceof Error ? error.message : String(error));
			setAdding(false);
		}
	};

	return (
		<>
			<button disabled={adding} onClick={() => void add()}>
				{strings.home.addExample}
			</button>
			{error && (
				<p className="error" role="alert">
					{strings.home.exampleFailed} {error}
				</p>
			)}
		</>
	);
}

function ProjectRow({ project }: { project: ProjectSummary }) {
	const registry = useRegistry();
	const [mode, setMode] = useState<'view' | 'rename' | 'delete'>('view');
	// The focus was on Cancel, now gone: it goes back to what asked.
	const [cancelled, setCancelled] = useState(false);
	const row = useRef<HTMLLIElement>(null);

	const remove = () => {
		// The row goes, and the focus with it: on to a neighbour, or New Project after the last.
		const neighbour = row.current?.nextElementSibling ?? row.current?.previousElementSibling;
		const next =
			neighbour?.querySelector('a') ??
			row.current?.closest('main')?.querySelector<HTMLElement>('button.primary');
		next?.focus();
		void forgetProject(registry, project.id);
	};

	return (
		<li className="project-row" ref={row}>
			{mode === 'rename' ? (
				<EditableText
					name="project-name"
					className="project-name-input"
					value={project.name}
					onChange={(name) => {
						registry.rename(project.id, name);
						void renameStoredProject(project.id, name);
					}}
					isEditing
					onEditingChange={(editing) => !editing && setMode('view')}
				/>
			) : (
				<Link className="project-name" to={`/p/${project.id}`}>
					{project.name}
				</Link>
			)}
			{project.shared && <span className="shared-badge">{strings.home.shared}</span>}
			<span className="project-date">
				{strings.home.updated}{' '}
				<time dateTime={new Date(project.updatedAt).toISOString()}>
					{updatedFormat.format(project.updatedAt)}
				</time>
			</span>
			{mode === 'delete' ? (
				// Keyed: without it React would make the Delete button the one that confirms, with
				// the focus, and a second Enter would delete.
				<Fragment key="confirm">
					<span>{project.shared ? strings.home.confirmRemove : strings.home.confirmDelete}</span>
					<button className="danger" onClick={remove}>
						{project.shared ? strings.home.remove : strings.home.delete}
					</button>
					<button
						autoFocus
						onClick={() => {
							setCancelled(true);
							setMode('view');
						}}
					>
						{strings.home.cancel}
					</button>
				</Fragment>
			) : (
				<Fragment key="actions">
					{/* A Shared Project is renamed inside it, where the rename syncs. */}
					{!project.shared && (
						<button
							onClick={() => {
								setCancelled(false);
								setMode('rename');
							}}
						>
							{strings.home.rename}
						</button>
					)}
					<button autoFocus={cancelled} onClick={() => setMode('delete')}>
						{project.shared ? strings.home.remove : strings.home.delete}
					</button>
				</Fragment>
			)}
		</li>
	);
}
