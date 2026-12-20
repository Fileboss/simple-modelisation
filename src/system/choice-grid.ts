/** Beyond this many choices, a section shows its most common ones first, under a search field. */
export const MOST_SHOWN = 5;

/** Lower case, without accents or hyphens: "Café" and "cafe", "time-series" and "Time series" match. */
const folded = (text: string) =>
	text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.replace(/-/g, ' ')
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

/**
 * A section as a grid shows it. With more than `MOST_SHOWN` choices in `total` it is
 * `long`: it has a search field, and some of them behind "Show all".
 */
export type ShownSection<T> = {
	group: string | undefined;
	choices: T[];
	total: number;
	long: boolean;
};

/**
 * What a grid shows. A long section has its `common` choices on top, in that
 * order, then the others once `unfolded`; folded, only the current one among them,
 * so that the choice made always shows. Its own search (`queries`, by section)
 * looks through all its choices, at the names and the starts of the keywords'
 * words ("sql" is not "nosql").
 */
export function shownSections<
	T extends { id: string; label: string; group?: string; keywords?: readonly string[] }
>(
	choices: T[],
	common: readonly string[],
	current: string | null | undefined,
	unfolded: readonly (string | undefined)[],
	queries: Readonly<Record<string, string>> = {}
): ShownSection<T>[] {
	return groupedChoices(choices).map(({ group, choices: all }) => {
		const total = all.length;
		if (total <= MOST_SHOWN) return { group, choices: all, total, long: false };
		const wanted = folded((queries[group ?? ''] ?? '').trim());
		if (wanted) {
			const matches = (c: T) =>
				folded(c.label).includes(wanted) ||
				c.keywords?.some((k) => ` ${folded(k)}`.includes(` ${wanted}`));
			return { group, choices: all.filter(matches), total, long: true };
		}
		const first = common.flatMap((id) => all.filter((c) => c.id === id));
		const others = all.filter((c) => !common.includes(c.id));
		const rest = unfolded.includes(group) ? others : others.filter((c) => c.id === current);
		return { group, choices: [...first, ...rest], total, long: true };
	});
}
