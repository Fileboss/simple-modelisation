import { useEffect, useState } from 'react';
import { useProjectVersion } from '../app/project-hooks';
import { useCanvas } from '../canvas/canvas-context';
import type { Diagram } from '@simple-modelisation/model/project.ts';
import { deriveMld } from '@simple-modelisation/model/sql/mld.ts';
import { linesText, mldLines, postgresScript } from '@simple-modelisation/model/sql/postgres.ts';
import { copyText } from '../ui/clipboard';
import { downloadText } from '../ui/download';
import { Icon } from '../ui/Icon';
import { readFlag, saveFlag } from '../ui/preference';
import { Segmented } from '../ui/Segmented';
import { strings } from '../ui/strings';

const OPEN_KEY = 'simple-modelisation:sql-panel-open';

/**
 * Under an MCD: its MLD and PostgreSQL script, live, in a panel that folds away;
 * `embedded` in a drawer, always open.
 */
export function SqlPanel({ diagram, embedded }: { diagram: Diagram; embedded?: boolean }) {
	const { project } = useCanvas();
	useProjectVersion(project);
	const [isFolded, setFolded] = useState(() => !readFlag(OPEN_KEY));
	const isOpen = embedded || !isFolded;
	const [tab, setTab] = useState<'mld' | 'sql'>('mld');
	const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
	useEffect(() => {
		if (copy === 'idle') return;
		const timer = setTimeout(() => setCopy('idle'), 2000);
		return () => clearTimeout(timer);
	}, [copy]);

	// The warning count shows even folded; the text is only built when it is seen.
	const mld = deriveMld(project.nodes(diagram.id), project.edges(diagram.id));
	const lines = isOpen && tab === 'mld' ? mldLines(mld) : [];
	const text = !isOpen ? '' : tab === 'mld' ? linesText(lines) : postgresScript(mld, diagram.name);

	const toggle = () => {
		setFolded(isOpen);
		saveFlag(OPEN_KEY, !isOpen);
	};

	return (
		<section
			className={`sql-panel ${isOpen ? 'sql-panel-open' : ''} ${embedded ? 'sql-panel-embedded' : ''}`}
		>
			<header className="sql-panel-bar">
				{!embedded && (
					<button
						className="sql-panel-toggle"
						aria-expanded={isOpen}
						onClick={toggle}
						aria-label={isOpen ? strings.sql.collapse : strings.sql.expand}
						title={isOpen ? strings.sql.collapse : strings.sql.expand}
					>
						<Icon name={isOpen ? 'down' : 'right'} />
					</button>
				)}
				<Segmented
					label={strings.sql.tabsLabel}
					choices={(['mld', 'sql'] as const).map((value) => ({
						value,
						label: strings.sql.tabs[value]
					}))}
					current={isOpen ? tab : undefined}
					onChoose={(name) => {
						setTab(name);
						if (!isOpen) toggle();
					}}
				/>
				{mld.warnings.length > 0 && (
					<span className="sql-warning-count">
						<Icon name="warning" />
						{mld.warnings.length} {strings.sql.warnings}
					</span>
				)}
				{isOpen && (
					<span className="sql-actions">
						<button
							onClick={() =>
								void copyText(text).then((done) => setCopy(done ? 'copied' : 'failed'))
							}
						>
							<span aria-live="polite">
								{copy === 'copied'
									? strings.sql.copied
									: copy === 'failed'
										? strings.sql.copyFailed
										: strings.sql.copy}
							</span>
						</button>
						<button
							onClick={() =>
								downloadText(`${diagram.name}.${tab === 'mld' ? 'txt' : 'sql'}`, text, 'text/plain')
							}
						>
							{strings.sql.download}
						</button>
					</span>
				)}
			</header>
			{isOpen && (
				<div className="sql-panel-body">
					{mld.warnings.length > 0 && (
						<ul className="sql-warnings">
							{mld.warnings.map((warning, index) => (
								<li key={index}>{warning}</li>
							))}
						</ul>
					)}
					{mld.tables.length === 0 && mld.views.length === 0 ? (
						<p className="panel-hint">{strings.sql.empty}</p>
					) : tab === 'mld' ? (
						<pre className="sql-output" translate="no">
							{/* Two tables can share a name (a warning), so lines are keyed by position. */}
							{lines.map((line, index) => (
								<div key={index} className={line.view ? 'mld-view' : undefined}>
									{line.table} = (
									{line.parts.map((part, index) => (
										<span key={index}>
											{index > 0 && ', '}
											{part.primary ? <u>{part.text}</u> : part.text}
										</span>
									))}
									);
								</div>
							))}
						</pre>
					) : (
						<pre className="sql-output" translate="no">
							{text}
						</pre>
					)}
				</div>
			)}
		</section>
	);
}
