import { useState } from 'react';
import { strings } from '../ui/strings';

type Props = {
	name: string;
	onRename: () => void;
	onDuplicate: () => void;
	onDelete: () => void;
};

/**
 * What can be done to a Diagram, as the entries of a menu that closes on a click.
 * Deleting asks first, in the menu, which stays open.
 */
export function DiagramActions({ name, onRename, onDuplicate, onDelete }: Props) {
	const [deletion, setDeletion] = useState<'idle' | 'asked' | 'cancelled'>('idle');
	return (
		<>
			<button onClick={onRename}>{strings.project.renameDiagram}</button>
			<button onClick={onDuplicate}>{strings.project.duplicateDiagram}</button>
			{deletion === 'asked' ? (
				<span className="confirm-inline">
					<span className="confirm-name">{strings.project.confirmDeleteDiagram(name)}</span>
					<button className="danger" onClick={onDelete}>
						{strings.home.delete}
					</button>
					<button
						autoFocus
						onClick={(e) => {
							e.stopPropagation();
							setDeletion('cancelled');
						}}
					>
						{strings.home.cancel}
					</button>
				</span>
			) : (
				<button
					className="menu-danger"
					// The focus was on Cancel, now gone.
					autoFocus={deletion === 'cancelled'}
					onClick={(e) => {
						e.stopPropagation();
						setDeletion('asked');
					}}
				>
					{strings.project.deleteDiagram}
				</button>
			)}
		</>
	);
}
