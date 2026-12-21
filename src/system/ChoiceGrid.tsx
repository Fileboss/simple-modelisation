import { useState, type ReactNode } from 'react';
import { strings } from '../ui/strings';
import { shownSections, type ShownSection } from './choice-grid';

export type Choice = {
	id: string;
	label: string;
	icon: ReactNode;
	/** Its section's heading (Frameworks, Products); a grid without groups has no headings. */
	group?: string;
	/** Words the search finds it by besides its label. */
	keywords?: readonly string[];
};

type Props = {
	/** The first tile, which clears the choice (Generic, Not specified). */
	none: Omit<Choice, 'id'>;
	choices: Choice[];
	/** The most common choices, which show first in a section with many. */
	common: readonly string[];
	current: string | null | undefined;
	onChoose: (id: string | null) => void;
	/**
	 * What goes with the other choice made (a Skin's Runtime): the rest is greyed, after
	 * the choices that fit, still clickable with `why` it does not fit as its tooltip, and
	 * `nothing` says so in a section where nothing fits.
	 */
	fit?: { fits: (id: string) => boolean; why: (id: string) => string; nothing: string };
};

/**
 * A grid of logo tiles, under their sections' headings when they have some. A
 * section with many has its own search field and shows its most common choices,
 * the rest behind "Show all". The first tile, or the current one again, clears
 * the choice.
 */
export function ChoiceGrid({ none, choices, common, current, onChoose, fit }: Props) {
	const [unfolded, setUnfolded] = useState<readonly (string | undefined)[]>([]);
	const [queries, setQueries] = useState<Readonly<Record<string, string>>>({});
	const sections = shownSections(choices, common, current, unfolded, queries, fit?.fits);
	const choose = (id: string | null) => {
		// Found: back to the common choices, the one made among them.
		setQueries({});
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
		const isOff = fit ? !fit.fits(choice.id) : false;
		return (
			<button
				key={choice.id}
				className={`skin ${isCurrent ? 'skin-current' : ''} ${isOff ? 'skin-off' : ''}`}
				// Clicked again, the current one is cleared, whether it fits or not.
				title={isCurrent ? strings.hosting.clear : isOff ? fit!.why(choice.id) : undefined}
				aria-description={isOff && !isCurrent ? fit!.why(choice.id) : undefined}
				aria-pressed={isCurrent}
				onClick={() => choose(isCurrent ? null : choice.id)}
			>
				{choice.icon}
				{choice.label}
			</button>
		);
	};
	const search = ({ group, total, long }: ShownSection<Choice>) => {
		if (!long) return null;
		const label = strings.choices.search(total, group);
		return (
			<input
				className="choice-search"
				type="search"
				name="choice-search"
				autoComplete="off"
				spellCheck={false}
				placeholder={label}
				aria-label={label}
				value={queries[group ?? ''] ?? ''}
				onChange={(e) => setQueries({ ...queries, [group ?? '']: e.target.value })}
			/>
		);
	};
	const toggle = ({ group, total, long }: ShownSection<Choice>) => {
		// A search shows all it finds.
		if (!long || queries[group ?? '']?.trim()) return null;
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
			{/* Clearing belongs to no section: it comes first, on its own when there are several. */}
			{grouped && <div className="skin-grid">{noneTile}</div>}
			{sections.map((section) => (
				<section key={section.group ?? ''} aria-label={section.group}>
					{section.group && <h4 className="choice-group">{section.group}</h4>}
					{search(section)}
					<div className="skin-grid">
						{!grouped && noneTile}
						{section.choices.map(tile)}
					</div>
					{fit && section.fitting === 0 && <p className="panel-hint">{fit.nothing}</p>}
					{section.choices.length === 0 && queries[section.group ?? '']?.trim() && (
						<p className="panel-hint">{strings.choices.noMatch}</p>
					)}
					{toggle(section)}
				</section>
			))}
		</>
	);
}
