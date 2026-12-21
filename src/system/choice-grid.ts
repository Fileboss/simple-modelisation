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
 * `long`: it has a search field, and some of them behind "Show all". `fitting` counts
 * its choices that go with the other choice made (all of them when nothing is ruled out).
 */
export type ShownSection<T> = {
	group: string | undefined;
	choices: T[];
	total: number;
	long: boolean;
	fitting: number;
};

/**
 * What a grid shows. In each section the choices that `fit` come first, those that do
 * not after them all. A long section, folded, has its `common` choices that fit on top,
 * in that order, then others that fit in place of the common ones that do not, and the current one
 * wherever it is, so that the choice made always shows; `unfolded`, then the rest. Its
 * own search (`queries`, by section) looks through all its choices, at the names and the
 * starts of the keywords' words ("sql" is not "nosql").
 */
export function shownSections<
	T extends { id: string; label: string; group?: string; keywords?: readonly string[] }
>(
	choices: T[],
	common: readonly string[],
	current: string | null | undefined,
	unfolded: readonly (string | undefined)[],
	queries: Readonly<Record<string, string>> = {},
	fits: (id: string) => boolean = () => true
): ShownSection<T>[] {
	return groupedChoices(choices).map(({ group, choices: all }) => {
		const total = all.length;
		const good = all.filter((c) => fits(c.id));
		const bad = all.filter((c) => !fits(c.id));
		const section = { group, total, fitting: good.length };
		if (total <= MOST_SHOWN) return { ...section, choices: [...good, ...bad], long: false };
		const wanted = folded((queries[group ?? ''] ?? '').trim());
		if (wanted) {
			const matches = (c: T) =>
				folded(c.label).includes(wanted) ||
				c.keywords?.some((k) => ` ${folded(k)}`.includes(` ${wanted}`));
			return { ...section, choices: [...good, ...bad].filter(matches), long: true };
		}
		// As many as the section has common ones: those ruled out give way to others that fit.
		const room = all.filter((c) => common.includes(c.id)).length;
		const first = common.flatMap((id) => good.filter((c) => c.id === id));
		const others = good.filter((c) => !first.includes(c));
		const filled = [...first, ...others.slice(0, Math.max(0, room - first.length))];
		const rest = [...others, ...bad].filter((c) => !filled.includes(c));
		const shown = unfolded.includes(group)
			? [...filled, ...rest]
			: [...filled, ...rest.filter((c) => c.id === current)];
		return { ...section, choices: shown, long: true };
	});
}
