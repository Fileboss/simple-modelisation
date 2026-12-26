import type { ReactNode } from 'react';
import { inkOf } from '@simple-modelisation/model/ink.ts';
import { strings } from '../ui/strings';

/** One button of a ChoiceRow: its value, its name, a picture before it, and a color for its text when not current. */
export type RowChoice<T extends string> = {
	value: T;
	label: string;
	icon?: ReactNode;
	color?: string;
};

type Props<T extends string> = {
	/** What the row is for, for screen readers (Kind, Flow). */
	label: string;
	/** The first button, which clears the choice (Not specified). */
	unset: string;
	unsetIcon?: ReactNode;
	choices: RowChoice<T>[];
	current: T | undefined;
	onChoose: (value: T | null) => void;
	/** One under the other, for names too long to share a line. */
	stacked?: boolean;
};

/** A short choice as a row of text buttons; the first one, or the current one again, clears it. */
export function ChoiceRow<T extends string>({
	label,
	unset,
	unsetIcon,
	choices,
	current,
	onChoose,
	stacked = false
}: Props<T>) {
	return (
		<div
			className={`choice-row ${stacked ? 'choice-row-stacked' : ''}`}
			role="group"
			aria-label={label}
		>
			{[{ value: null, label: unset, icon: unsetIcon }, ...choices].map((choice) => {
				const isCurrent = (current ?? null) === choice.value;
				const color = 'color' in choice && !isCurrent ? choice.color : undefined;
				return (
					<button
						key={choice.value ?? 'none'}
						className="option"
						style={color ? { color: inkOf(color) } : undefined}
						title={isCurrent && choice.value ? strings.hosting.clear : undefined}
						aria-pressed={isCurrent}
						onClick={() => onChoose(isCurrent ? null : choice.value)}
					>
						{choice.icon}
						{choice.label}
					</button>
				);
			})}
		</div>
	);
}
