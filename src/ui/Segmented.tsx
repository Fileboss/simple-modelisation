type Props<T extends string> = {
	/** What it switches, for screen readers (Notation). */
	label: string;
	choices: readonly { value: T; label: string }[];
	/** None while what it switches is folded away. */
	current: T | undefined;
	onChoose: (value: T) => void;
};

/** A switch between a few ways to see the same thing, one of them always on. */
export function Segmented<T extends string>({ label, choices, current, onChoose }: Props<T>) {
	return (
		<div className="segmented" role="group" aria-label={label}>
			{choices.map((choice) => (
				<button
					key={choice.value}
					aria-pressed={choice.value === current}
					onClick={() => onChoose(choice.value)}
				>
					{choice.label}
				</button>
			))}
		</div>
	);
}
