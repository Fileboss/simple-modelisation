/** Beyond this many choices, a section shows its most common ones first, and its grid a search field. */
export const MOST_SHOWN = 5;

/** Lower case, without accents: "Café" and "cafe" match. */
const folded = (text: string) =>
	text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase();

/**
 * Choices cut into their sections, in the order the sections first appear;
 * choices without a group make one unnamed section.
 */
export function groupedChoices<T extends { group?: string }>(
	choices: T[]
): { group: string | undefined; choices: T[] }[] {
	const sections: { group: string | undefined; choices: T[] }[] = [];
	for (const choice of choices) {
		const section = sections.find((s) => s.group === choice.group);
		if (section) section.choices.push(choice);
		else sections.push({ group: choice.group, choices: [choice] });
	}
	return sections;
}

/** A section as a grid shows it: `total` choices, some of them behind "Show all" when it `folds`. */
export type ShownSection<T> = {
	group: string | undefined;
	choices: T[];
	total: number;
	folds: boolean;
};

/**
 * What a grid shows. A section of more than `MOST_SHOWN` choices has its `common`
 * ones on top, in that order, then the others once `unfolded`; folded, only the
 * current one among them, so that the choice made always shows. A `query` looks
 * through every section, folded or not, and leaves out those without a match.
 */
export function shownSections<T extends { id: string; label: string; group?: string }>(
	choices: T[],
	common: readonly string[],
	current: string | null | undefined,
	unfolded: readonly (string | undefined)[],
	query = ''
): ShownSection<T>[] {
	const wanted = folded(query.trim());
	const sections = groupedChoices(choices);
	if (wanted) {
		return sections
			.map(({ group, choices: all }) => {
				const matching = all.filter((c) => folded(c.label).includes(wanted));
				return { group, choices: matching, total: all.length, folds: false };
			})
			.filter((s) => s.choices.length > 0);
	}
	return sections.map(({ group, choices: all }) => {
		const total = all.length;
		if (total <= MOST_SHOWN) return { group, choices: all, total, folds: false };
		const first = common.flatMap((id) => all.filter((c) => c.id === id));
		const others = all.filter((c) => !common.includes(c.id));
		const rest = unfolded.includes(group) ? others : others.filter((c) => c.id === current);
		return { group, choices: [...first, ...rest], total, folds: true };
	});
}
