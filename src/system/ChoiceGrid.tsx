import { useState, type ReactNode } from 'react';
import { strings } from '../ui/strings';
import { MOST_SHOWN, shownSections, type ShownSection } from './choice-grid';

export type Choice = {
	id: string;
	label: string;
	icon: ReactNode;
	/** Its section's heading (Frameworks, Products); a grid without groups has no headings. */
	group?: string;
};

type Props = {
	/** The first tile, which clears the choice (Generic, Not specified). */
	none: Omit<Choice, 'id'>;
	choices: Choice[];
	/** The most common choices, which show first in a section with many. */
	common: readonly string[];
	current: string | null | undefined;
	onChoose: (id: string | null) => void;
};

/**
 * A grid of logo tiles, under their sections' headings when they have some. A
 * section with many shows its most common choices, the rest behind its own
 * "Show all"; a search field on top looks through them all. The first tile, or
 * the current one again, clears the choice.
 */
export function ChoiceGrid({ none, choices, common, current, onChoose }: Props) {
	const [unfolded, setUnfolded] = useState<readonly (string | undefined)[]>([]);
	const [query, setQuery] = useState('');
	const sections = shownSections(choices, common, current, unfolded, query);
	const choose = (id: string | null) => {
		// Found: back to the common choices, the one made among them.
		setQuery('');
		onChoose(id);
	};
	const noneTile = (
		<button
			className={`skin ${current ? '' : 'skin-current'}`}
			aria-pressed={!current}
			onClick={() => choose(null)}
		>
			{none.icon}
			{none.label}
		</button>
	);
	const tile = (choice: Choice) => {
		const isCurrent = choice.id === current;
		return (
			<button
				key={choice.id}
				className={`skin ${isCurrent ? 'skin-current' : ''}`}
				title={isCurrent ? strings.hosting.clear : undefined}
				aria-pressed={isCurrent}
				onClick={() => choose(isCurrent ? null : choice.id)}
			>
				{choice.icon}
				{choice.label}
			</button>
		);
	};
	const toggle = ({ group, total, folds }: ShownSection<Choice>) => {
		if (!folds) return null;
		const isUnfolded = unfolded.includes(group);
		return (
			<button
				className="choice-more"
				aria-expanded={isUnfolded}
				onClick={() =>
					setUnfolded(isUnfolded ? unfolded.filter((g) => g !== group) : [...unfolded, group])
				}
			>
				{isUnfolded ? strings.choices.showLess : strings.choices.showAll(total)}
			</button>
		);
	};
	const grouped = choices.some((c) => c.group);

	return (
		<>
			{choices.length > MOST_SHOWN && (
				<input
					className="choice-search"
					type="search"
					name="choice-search"
					autoComplete="off"
					spellCheck={false}
					placeholder={strings.choices.search(choices.length)}
					aria-label={strings.choices.search(choices.length)}
					value={query}
					onChange={(e) => setQuery(e.target.value)}
				/>
			)}
			{/* Clearing belongs to no section: it comes first, on its own when there are several. */}
			{(grouped || sections.length === 0) && <div className="skin-grid">{noneTile}</div>}
			{sections.map((section) => (
				<section key={section.group ?? ''} aria-label={section.group}>
					{section.group && <h4 className="choice-group">{section.group}</h4>}
					<div className="skin-grid">
						{!grouped && noneTile}
						{section.choices.map(tile)}
					</div>
					{toggle(section)}
				</section>
			))}
			{sections.length === 0 && <p className="panel-hint">{strings.choices.noMatch}</p>}
		</>
	);
}
