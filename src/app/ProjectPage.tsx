import { isTypingTarget, isUndoKey } from '../ui/typing';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import type { Diagram, DiagramKind, ProjectDocument } from '@simple-modelisation/model/project.ts';
import { DiagramCanvas, type CanvasKind } from '../canvas/DiagramCanvas';
import { EditableText } from '../canvas/EditableText';
import { mcdKind } from '../mcd/mcd-kind';
import { systemKind } from '../system/system-kind';
import type { ImageFormat } from '../canvas/export-image';
import { exportOpenDiagram, type ExportOptions } from '../canvas/exporter';
import { copyText } from '../ui/clipboard';
import { downloadBlob, downloadText } from '../ui/download';
import { allDiagramsZip, fileName } from '../canvas/export-all';
import { readExportOptions, saveExportOptions } from './export-preference';
import { AddLabel } from '../ui/AddLabel';
import { Icon } from '../ui/Icon';
import { useDocumentTitle } from '../ui/document-title';
import { strings } from '../ui/strings';
import { useTransientNote } from '../ui/transient-note';
import { useSmallScreen } from '../ui/media';
import { useMenuDismiss } from '../ui/menu';
import { PopoverMenu } from '../ui/PopoverMenu';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { shareLink, type SyncStatus } from '../storage/sync';
import { Avatars } from '../presence/Avatars';
import { reportPresence, usePresence } from '../presence/presence-context';
import { PresenceProvider } from '../presence/PresenceProvider';
import { useProjectDocument, useProjectVersion, useSync } from './project-hooks';
import { DiagramActions } from './DiagramActions';
import { DiagramKindIcon } from './DiagramKindIcon';
import { DiagramTabs } from './DiagramTabs';
import { forgetProject, makeLocalCopy } from './project-storage';
import { useProjects, useRegistry } from './registry-context';
import { listing } from './listing';
import { announceReplaced, subscribeReplaced } from '../storage/tab-channel';

/** What the skip button at the top of the page goes to. */
const DIAGRAM_ID = 'diagram';

/** The canvas itself, past the palette; the page's content when no Diagram is open. */
function focusDiagram() {
	const main = document.getElementById(DIAGRAM_ID);
	(main?.querySelector<HTMLElement>('.flow') ?? main)?.focus();
}

const KINDS: Record<DiagramKind, CanvasKind> = {
	system: systemKind,
	mcd: mcdKind
};

export function ProjectPage() {
	const { projectId = '' } = useParams();
	const summary = useProjects().find((p) => p.id === projectId);
	// A Project leaving the list while shown was deleted in another tab.
	const [seen, setSeen] = useState<string | null>(null);
	const shown = listing(seen, projectId, summary !== undefined);
	if (shown.seen !== seen) setSeen(shown.seen);
	const project = useProjectDocument(summary ? projectId : null);
	const { status, awareness } = useSync(projectId, project, summary?.shared ?? false);
	const registry = useRegistry();
	const navigate = useNavigate();
	const smallScreen = useSmallScreen();

	// Stopping sharing opens the Local copy; the Shared Project is dropped once its page
	// has closed (its document, sync and list subscriptions gone), not before.
	const retired = useRef<string | null>(null);
	/** The Local copy opened by stopping sharing here: the focus goes to its header. */
	const [ownCopy, setOwnCopy] = useState<string | null>(null);
	useEffect(() => {
		const old = retired.current;
		if (!old || old === projectId) return;
		retired.current = null;
		void forgetProject(registry, old);
	}, [projectId, registry]);
	const openCopy = (copyId: string) => {
		retired.current = projectId;
		setOwnCopy(copyId);
		// Before the Shared Project leaves the list: the other tabs showing it follow.
		announceReplaced(projectId, copyId);
		void navigate(`/p/${copyId}`, { replace: true });
	};
	// Stopping sharing in another tab: open its Local copy too.
	useEffect(
		() =>
			subscribeReplaced(projectId, (copyId) => void navigate(`/p/${copyId}`, { replace: true })),
		[projectId, navigate]
	);

	if (!summary) {
		return (
			<main className="status">
				<p>
					{shown.listing === 'deleted'
						? strings.project.deletedElsewhere
						: strings.project.notFound}
				</p>
				<Link to="/">{strings.project.backHome}</Link>
			</main>
		);
	}

	return (
		<PresenceProvider awareness={awareness}>
			{/* The whole page, header included; another Project starts afresh. */}
			<ErrorBoundary key={projectId}>
				<div className="project">
					<button className="skip-button" onClick={focusDiagram}>
						{strings.canvas.skipToDiagram}
					</button>
					{smallScreen && project ? (
						<CompactHeader
							project={project}
							projectId={projectId}
							status={status}
							onCopied={openCopy}
							isOwnCopy={ownCopy === projectId}
						/>
					) : (
						<header className="project-header">
							<BackHome />
							<h1>
								{project ? (
									<EditableText
										button
										name="project-name"
										value={project.name()}
										onChange={(name) => project.rename(name)}
									/>
								) : (
									<span>{summary.name}</span>
								)}
							</h1>
							<span
								className={`sync-status sync-${status}`}
								role="status"
								title={strings.project.status[status]}
							>
								{strings.project.status[status]}
							</span>
							{project && <Avatars project={project} />}
							{project && (
								<ProjectActions
									project={project}
									projectId={projectId}
									status={status}
									onCopied={openCopy}
									isOwnCopy={ownCopy === projectId}
								/>
							)}
						</header>
					)}
					{project ? (
						<ProjectWorkspace project={project} tabs={!smallScreen} />
					) : (
						<main className="status">{strings.loading}</main>
					)}
				</div>
			</ErrorBoundary>
		</PresenceProvider>
	);
}

type ActionsProps = {
	project: ProjectDocument;
	projectId: string;
	status: SyncStatus;
	onCopied: (copyId: string) => void;
	/** Just opened by stopping sharing: its first button takes the focus, which went with the page. */
	isOwnCopy: boolean;
	/** In the phone's menu: undo and redo stay outside it. */
	inMenu?: boolean;
};

/** Focuses `target` as it appears, when `when` and nothing else has the focus. */
function useFocusLeft(target: RefObject<HTMLElement | null>, when: boolean) {
	useEffect(() => {
		if (when && document.activeElement === document.body) target.current?.focus();
	}, [target, when]);
}

function BackHome() {
	return (
		<Link to="/" className="back-home">
			<Icon name="back" />
			{strings.project.backHome}
		</Link>
	);
}

/**
 * The header on a small screen, on one line: a menu for the Project's actions, the
 * open Diagram as a picker, undo and redo.
 */
function CompactHeader(props: ActionsProps) {
	const { project, status, isOwnCopy } = props;
	useProjectVersion(project);
	const menu = useRef<HTMLDetailsElement>(null);
	useMenuDismiss(menu);
	const menuButton = useRef<HTMLElement>(null);
	useFocusLeft(menuButton, isOwnCopy);
	const [renaming, setRenaming] = useState(false);
	return (
		<header className="project-header compact-header">
			{/* The status shows in the menu, closed most of the time. */}
			<span className="visually-hidden" role="status">
				{strings.project.status[status]}
			</span>
			<details className="header-menu" ref={menu}>
				<summary ref={menuButton} aria-label={strings.project.menu}>
					<Icon name="menu" size={20} />
				</summary>
				<div className="header-menu-options">
					<BackHome />
					<div className="header-menu-name">
						<EditableText
							name="project-name"
							value={project.name()}
							onChange={(name) => project.rename(name)}
							isEditing={renaming}
							onEditingChange={setRenaming}
						/>
						{!renaming && (
							<button data-focus-back="project-name" onClick={() => setRenaming(true)}>
								{strings.project.rename}
							</button>
						)}
					</div>
					<span className={`sync-status sync-${status}`}>{strings.project.status[status]}</span>
					<ProjectActions {...props} inMenu />
				</div>
			</details>
			<DiagramPicker project={project} />
			<Avatars project={project} />
			<button
				className="header-icon"
				aria-label={strings.project.undo}
				title={strings.project.undo}
				aria-disabled={!project.canUndo()}
				onClick={() => project.undo()}
			>
				<Icon name="undo" size={20} />
			</button>
			<button
				className="header-icon"
				aria-label={strings.project.redo}
				title={strings.project.redo}
				aria-disabled={!project.canRedo()}
				onClick={() => project.redo()}
			>
				<Icon name="redo" size={20} />
			</button>
		</header>
	);
}

/** The open Diagram's name, opening the list of Diagrams: switch, add, rename, delete. */
function DiagramPicker({ project }: { project: ProjectDocument }) {
	const { diagrams, open, select, add, duplicate } = useOpenDiagram(project);
	const menu = useRef<HTMLDetailsElement>(null);
	useMenuDismiss(menu);
	// The Diagram being renamed: if a peer deletes it, the name typed is not another's.
	const [renaming, setRenaming] = useState<string | null>(null);
	if (renaming !== null && renaming !== open?.id) setRenaming(null);
	// Closing the menu forgets a deletion not confirmed.
	const [closings, setClosings] = useState(0);
	const close = () => menu.current?.removeAttribute('open');

	if (open && renaming === open.id) {
		return (
			<div className="diagram-picker">
				<EditableText
					name="diagram-name"
					value={open.name}
					onChange={(name) => project.renameDiagram(open.id, name)}
					isEditing
					onEditingChange={(editing) => setRenaming(editing ? open.id : null)}
				/>
			</div>
		);
	}
	return (
		<details
			className="diagram-picker"
			ref={menu}
			onToggle={(e) => {
				if (!e.currentTarget.open) setClosings((n) => n + 1);
			}}
		>
			<summary data-focus-back="diagram-name">
				{open ? <DiagramLabel diagram={open} /> : strings.project.diagrams}
				<Icon name="down" />
			</summary>
			<div className="header-menu-options" onClick={close}>
				{diagrams.map((d) => (
					<button
						key={d.id}
						aria-current={d.id === open?.id || undefined}
						onClick={() => select(d.id)}
					>
						<DiagramLabel diagram={d} />
					</button>
				))}
				<hr />
				<button onClick={() => add('system')}>
					<AddLabel>{strings.project.addSystem}</AddLabel>
				</button>
				<button onClick={() => add('mcd')}>
					<AddLabel>{strings.project.addMcd}</AddLabel>
				</button>
				{open && (
					<>
						<hr />
						<DiagramActions
							key={`${open.id} ${closings}`}
							name={open.name}
							onRename={() => setRenaming(open.id)}
							onDuplicate={() => duplicate(open.id)}
							onDelete={() => project.deleteDiagram(open.id)}
						/>
					</>
				)}
			</div>
		</details>
	);
}

function DiagramLabel({ diagram }: { diagram: Diagram }) {
	return (
		<span className="tab-name">
			<DiagramKindIcon kind={diagram.kind} />
			<span className="diagram-label-name">{diagram.name}</span>
		</span>
	);
}

/** The Diagram open in the page (from the URL), and the ways to change it. */
function useOpenDiagram(project: ProjectDocument) {
	const [searchParams, setSearchParams] = useSearchParams();
	const diagrams = project.diagrams();
	const named = (key: string) => diagrams.find((d) => d.id === searchParams.get(key));
	// A copy undone or deleted gives way to what it was made from.
	const asked = named('d') ?? named('from');
	const open = asked ?? diagrams[0];
	// The first one, opened because none was asked for, stays open when tabs move.
	const unpinned = asked ? undefined : open?.id;
	useEffect(() => {
		if (unpinned) setSearchParams({ d: unpinned }, { replace: true });
	}, [unpinned, setSearchParams]);
	const select = (id: string) => setSearchParams({ d: id }, { replace: true });
	const add = (kind: DiagramKind) => {
		project.stopCapturing();
		select(project.addDiagram(kind));
	};
	const duplicate = (id: string) => {
		setSearchParams({ d: project.duplicateDiagram(id), from: id }, { replace: true });
	};
	return { diagrams, open, select, add, duplicate };
}

function ProjectActions(props: ActionsProps) {
	const { project, projectId, status, onCopied, isOwnCopy, inMenu } = props;
	useUndoShortcuts(project);
	// Undo and Redo follow each change: whether there is anything to undo.
	useProjectVersion(project);
	const registry = useRegistry();
	const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
	const shareButton = useRef<HTMLButtonElement>(null);
	useFocusLeft(shareButton, isOwnCopy);

	const share = async () => {
		if (status === 'local') registry.setShared(projectId, true);
		setCopy((await copyText(shareLink(projectId))) ? 'copied' : 'failed');
	};
	useEffect(() => {
		if (copy !== 'copied') return;
		const timer = setTimeout(() => setCopy('idle'), 2000);
		return () => clearTimeout(timer);
	}, [copy]);

	return (
		<div className="project-actions">
			<button ref={shareButton} className="primary" onClick={() => void share()}>
				<span aria-live="polite">
					{copy === 'copied'
						? strings.project.linkCopied
						: status === 'local'
							? strings.project.share
							: strings.project.copyLink}
				</span>
			</button>
			{status !== 'local' && (
				<StopSharing project={project} projectId={projectId} onCopied={onCopied} />
			)}
			{!inMenu && (
				<>
					{/* Not `disabled`: the last undo would lose the keyboard focus. */}
					<button aria-disabled={!project.canUndo()} onClick={() => project.undo()}>
						{strings.project.undo}
					</button>
					<button aria-disabled={!project.canRedo()} onClick={() => project.redo()}>
						{strings.project.redo}
					</button>
				</>
			)}
			<ExportMenu project={project} />
			{/* Last: in the phone's menu, going as a button is pressed, it must not move that button. */}
			{copy === 'failed' && (
				<label
					className="share-link"
					// Its text and edges are part of it: the link keeps the focus.
					onMouseDown={(e) => {
						if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
					}}
				>
					{strings.project.copyFailed}
					<input
						readOnly
						autoFocus
						name="share-link"
						spellCheck={false}
						value={shareLink(projectId)}
						onFocus={(e) => e.currentTarget.select()}
						// Gone once left; not when the window is, to paste the link elsewhere.
						onBlur={(e) => {
							if (document.activeElement !== e.currentTarget) setCopy('idle');
						}}
						onKeyDown={(e) => {
							if (e.key !== 'Escape') return;
							// The card only, not the phone's menu around it.
							e.stopPropagation();
							shareButton.current?.focus();
						}}
					/>
				</label>
			)}
		</div>
	);
}

/**
 * Stops sharing on this device: stores and lists a Local copy under a new id,
 * so that sharing it again gives a new link; `onCopied` then opens it. Others
 * keep the Shared Project.
 */
function StopSharing({ projectId, project, onCopied }: StopSharingProps) {
	const registry = useRegistry();
	const [isCopying, setCopying] = useState(false);
	const [note, setNote] = useTransientNote(8000);

	const stop = async () => {
		setCopying(true);
		try {
			onCopied(await makeLocalCopy(registry, projectId, project.doc));
		} catch (error) {
			console.error('Stop sharing failed', error);
			setCopying(false);
			setNote(strings.project.stopSharingFailed);
		}
	};

	return (
		<>
			{note && (
				<span className="header-note" role="alert">
					{note}
				</span>
			)}
			{/* Asked in a popover: in the header, the question would push everything around. */}
			<PopoverMenu trigger={strings.project.stopSharing} disabled={isCopying}>
				<div className="popover-confirm">
					<p>{strings.project.confirmStopSharing}</p>
					<button className="danger" onClick={() => void stop()}>
						{strings.project.stopSharing}
					</button>
					<button data-first-focus>{strings.home.cancel}</button>
				</div>
			</PopoverMenu>
		</>
	);
}

type StopSharingProps = {
	projectId: string;
	project: ProjectDocument;
	onCopied: (copyId: string) => void;
};

/** Export: the Project as JSON, its Diagrams as images, drawn as the checkboxes say. */
function ExportMenu({ project }: { project: ProjectDocument }) {
	const menu = useRef<HTMLDetailsElement>(null);
	const [note, setNote] = useTransientNote();
	const [options, setOptions] = useState(readExportOptions);
	const choose = (change: Partial<ExportOptions>) => {
		const next = { ...options, ...change };
		setOptions(next);
		saveExportOptions(next);
	};

	// Closes on a click elsewhere or on Escape, like a menu.
	useMenuDismiss(menu);
	const exportAll = async () => {
		try {
			// Every image at the model's estimates, as over MCP, the open Diagram included: its
			// own SVG export, at the sizes the canvas measured, may differ slightly.
			const zip = await allDiagramsZip(project, (d, nodes) =>
				KINDS[d.kind].drawSvg(d.id, nodes, project.edges(d.id), () => undefined, options)
			);
			if (!zip) return setNote(strings.project.nothingToZip);
			downloadBlob(`${fileName(project.name())}.zip`, zip);
		} catch (error) {
			console.error('Export failed', error);
			setNote(strings.project.exportFailed);
		}
	};

	const exportImage = async (format: ImageFormat) => {
		try {
			if (!(await exportOpenDiagram(format, options))) setNote(strings.project.nothingToExport);
		} catch (error) {
			console.error('Image export failed', error);
			setNote(strings.project.exportFailed);
		}
	};

	return (
		<>
			{note && <span className="header-note">{note}</span>}
			<details className="export-menu" ref={menu}>
				<summary>{strings.project.export}</summary>
				<div className="export-options" onClick={() => menu.current?.removeAttribute('open')}>
					<button
						onClick={() =>
							downloadText(
								`${project.name()}.json`,
								JSON.stringify(project.toFile(), null, 2),
								'application/json'
							)
						}
					>
						{strings.project.exportProject}
					</button>
					{(['png', 'svg'] as const).map((format) => (
						<button key={format} onClick={() => void exportImage(format)}>
							{strings.project.exportImage[format]}
						</button>
					))}
					<button onClick={() => void exportAll()}>{strings.project.exportAll}</button>
					{/* Settings, not actions: checking one leaves the menu open. */}
					<label className="export-check" onClick={(e) => e.stopPropagation()}>
						<input
							type="checkbox"
							name="include-legend"
							checked={options.legend}
							onChange={(e) => choose({ legend: e.target.checked })}
						/>
						{strings.project.includeLegend}
					</label>
					<label className="export-check" onClick={(e) => e.stopPropagation()}>
						<input
							type="checkbox"
							name="transparent-background"
							checked={options.transparent}
							onChange={(e) => choose({ transparent: e.target.checked })}
						/>
						{strings.project.transparentBackground}
					</label>
				</div>
			</details>
		</>
	);
}

/** The open Diagram, under its tabs (`tabs`; on a small screen the header picks it). */
function ProjectWorkspace({ project, tabs }: { project: ProjectDocument; tabs: boolean }) {
	useProjectVersion(project);
	const { diagrams, open, select, add, duplicate } = useOpenDiagram(project);
	// Entries this version cannot read (malformed, or from another version): left out, and said.
	const unreadable = project.unreadable(open?.id);
	useDocumentTitle(open?.name, project.name());

	// Others see which Diagram this Participant is on; the canvas reports its own cursor and selection.
	const { awareness } = usePresence();
	const openId = open?.id ?? null;
	useEffect(() => {
		reportPresence(awareness, { diagramId: openId });
	}, [awareness, openId]);

	return (
		<>
			{unreadable > 0 && (
				<p className="unreadable-note" role="status">
					{strings.project.unreadable(unreadable)}
				</p>
			)}
			{tabs && (
				<DiagramTabs
					project={project}
					diagrams={diagrams}
					openId={open?.id}
					onSelect={select}
					onDuplicate={duplicate}
					onAdd={add}
				/>
			)}
			<main className="canvas" id={DIAGRAM_ID} tabIndex={-1}>
				{open ? (
					<DiagramCanvas key={open.id} project={project} diagram={open} kind={KINDS[open.kind]} />
				) : (
					<div className="status">
						<p>{strings.project.noDiagrams}</p>
						<div className="status-actions">
							<button onClick={() => add('system')}>
								<DiagramKindIcon kind="system" decorative />
								{strings.project.addSystem}
							</button>
							<button onClick={() => add('mcd')}>
								<DiagramKindIcon kind="mcd" decorative />
								{strings.project.addMcd}
							</button>
						</div>
					</div>
				)}
			</main>
		</>
	);
}

/**
 * Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z redoes, except in a field typed in since it took the
 * focus: the browser undoes the typing. In one just saved with Enter, they undo what it saved.
 * A longer text, saved when it is left, is always being written.
 */
function useUndoShortcuts(project: ProjectDocument) {
	useEffect(() => {
		let typedIn: EventTarget | null = null;
		const onFocus = () => (typedIn = null);
		const onInput = (e: Event) => {
			// A list has nothing to undo by itself.
			if (!(e.target instanceof HTMLSelectElement)) typedIn = e.target;
		};
		const onKeyDown = (e: KeyboardEvent) => {
			if (!isUndoKey(e)) return;
			const isWritten = e.target === typedIn || e.target instanceof HTMLTextAreaElement;
			if (isWritten && isTypingTarget(e.target)) return;
			e.preventDefault();
			if (e.shiftKey) project.redo();
			else project.undo();
		};
		window.addEventListener('focusin', onFocus);
		window.addEventListener('input', onInput);
		window.addEventListener('keydown', onKeyDown);
		return () => {
			window.removeEventListener('focusin', onFocus);
			window.removeEventListener('input', onInput);
			window.removeEventListener('keydown', onKeyDown);
		};
	}, [project]);
}
