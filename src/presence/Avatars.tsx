import { useState } from 'react';
import { EditableText } from '../canvas/EditableText';
import { useProjectVersion } from '../app/project-hooks';
import type { ProjectDocument } from '@simple-modelisation/model/project.ts';
import { inkOn } from '@simple-modelisation/model/ink.ts';
import { strings } from '../ui/strings';
import { initials } from './presence';
import { useParticipants, usePresence } from './presence-context';

/** How many others the header has room for on a narrow window; past that, a count. */
const MAX_OTHERS = 3;

/** Who is on the Project: oneself first (click to rename), then the others with their Diagram. */
export function Avatars({ project }: { project: ProjectDocument }) {
	const { awareness, identity, rename } = usePresence();
	const participants = useParticipants();
	// Tooltips name each Participant's Diagram: follow renames and deletions.
	useProjectVersion(project);
	const [isRenaming, setRenaming] = useState(false);
	if (!awareness) return null;

	const shown =
		participants.length > MAX_OTHERS ? participants.slice(0, MAX_OTHERS - 1) : participants;
	const more = participants.slice(shown.length);
	const diagramName = (id: string | null) => project.diagrams().find((d) => d.id === id)?.name;

	return (
		<div className="avatars">
			{isRenaming ? (
				<EditableText
					name="participant-name"
					className="avatar-rename"
					value={identity.name}
					onChange={rename}
					isEditing
					onEditingChange={setRenaming}
				/>
			) : (
				<button
					className="avatar avatar-me"
					data-focus-back="participant-name"
					style={{ background: identity.color, color: inkOn(identity.color) }}
					title={`${identity.name} (${strings.presence.you}) · ${strings.presence.renameHint}`}
					aria-label={`${identity.name} (${strings.presence.you})`}
					onClick={() => setRenaming(true)}
				>
					{initials(identity.name)}
				</button>
			)}
			{shown.map((p) => {
				const where = diagramName(p.diagramId);
				return (
					<span
						key={p.clientId}
						className="avatar"
						role="img"
						style={{ background: p.color, color: inkOn(p.color) }}
						title={where ? `${p.name} · ${where}` : p.name}
						aria-label={p.name}
					>
						{initials(p.name)}
					</span>
				);
			})}
			{more.length > 0 && (
				<span
					className="avatar avatar-more"
					role="img"
					title={more.map((p) => p.name).join(', ')}
					aria-label={strings.presence.more(more.map((p) => p.name))}
				>
					+{more.length}
				</span>
			)}
		</div>
	);
}
