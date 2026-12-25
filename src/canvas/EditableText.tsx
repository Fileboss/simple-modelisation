import { useRef, useState, type ReactNode } from 'react';
import { fieldAttributes, type FieldName } from '../ui/fieldAttributes';
import { strings } from '../ui/strings';

type Props = {
	/** The field's form name, after what it holds: `entity-name`, `diagram-name`. */
	name: FieldName;
	/** Text written as prose (an Area's label): the spell check stays on. */
	prose?: boolean;
	value: string;
	onChange: (value: string) => void;
	className?: string;
	/** Whether an empty value is saved (an Area's label) or ignored (a name). */
	allowBlank?: boolean;
	/** What shows when not editing, if not the value itself (an Attribute with its type). */
	display?: ReactNode;
	/** Controls the editing state from outside (e.g. a Rename button); otherwise double-click starts it. */
	isEditing?: boolean;
	onEditingChange?: (isEditing: boolean) => void;
	/** Shown as a button that starts editing on a click, so that the keyboard can too. */
	button?: boolean;
};

/**
 * Text that turns into an input; Enter or leaving the field saves a changed
 * value (not a blank one, unless allowed), Escape cancels.
 */
export function EditableText({
	name,
	prose = false,
	value,
	onChange,
	className,
	display,
	allowBlank = false,
	button = false,
	...control
}: Props) {
	const [isEditingLocally, setEditingLocally] = useState(false);
	// What the edit started from: left unchanged, it saves nothing, or it would undo a change
	// a peer or an agent made meanwhile.
	const started = useRef('');
	// Where the focus was, and goes back to once Enter or Escape ends the edit.
	const opener = useRef<HTMLElement | null>(null);
	const [isBack, setBack] = useState(false);
	const isEditing = control.isEditing ?? isEditingLocally;
	const setEditing = (editing: boolean) => {
		setEditingLocally(editing);
		control.onEditingChange?.(editing);
	};

	/** Enter or Escape removes the field: the focus goes back to what holds it, or what opened it. */
	const giveFocusBack = (field: HTMLElement) => {
		const around = field.closest<HTMLElement>('[tabindex="0"]');
		setBack(true);
		requestAnimationFrame(() => {
			if (document.activeElement && document.activeElement !== document.body) return;
			// A button drawn again in the field's place is marked with the field's name.
			const marked = document.querySelector<HTMLElement>(`[data-focus-back="${name}"]`);
			[around, opener.current, marked]
				.find((element) => element?.isConnected && element.getClientRects().length > 0)
				?.focus({ preventScroll: true });
		});
	};

	if (!isEditing && button) {
		return (
			<button
				type="button"
				className={`editable-button ${className ?? ''}`}
				title={strings.project.renameHint(value)}
				autoFocus={isBack}
				onClick={() => {
					setBack(false);
					setEditing(true);
				}}
			>
				{display ?? value}
			</button>
		);
	}

	if (!isEditing) {
		return (
			<span className={className} data-editable onDoubleClick={() => setEditing(true)}>
				{display ?? value}
			</span>
		);
	}

	return (
		<input
			{...fieldAttributes(name, prose)}
			aria-label={strings.fields[name]}
			className={`nodrag inline-input ${className ?? ''}`}
			autoFocus
			defaultValue={value}
			size={Math.max(value.length, 4)}
			onClick={(e) => e.stopPropagation()}
			onFocus={(e) => {
				started.current = e.currentTarget.value;
				if (e.relatedTarget instanceof HTMLElement) opener.current = e.relatedTarget;
			}}
			onBlur={(e) => {
				const next = e.currentTarget.value.trim();
				if ((next || allowBlank) && next !== started.current && next !== value) onChange(next);
				setEditing(false);
			}}
			onKeyDown={(e) => {
				e.stopPropagation();
				if (e.key !== 'Enter' && e.key !== 'Escape') return;
				// Or Enter would also press the button that takes the focus back.
				e.preventDefault();
				giveFocusBack(e.currentTarget);
				if (e.key === 'Enter') e.currentTarget.blur();
				else setEditing(false);
			}}
		/>
	);
}
