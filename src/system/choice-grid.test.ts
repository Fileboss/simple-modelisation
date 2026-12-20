import { describe, expect, it } from 'vitest';
import { groupedChoices, shownSections } from './choice-grid';

const named = (labels: string[], group?: string) =>
	labels.map((label) => ({ id: label.toLowerCase(), label, group }));
const runtimes = named(['Node.js', 'Spring Boot', 'Go', 'Bun', 'Python', 'Rust', 'Café']);
const short = named(['Caddy', 'GitHub'], 'Products');
const labels = (sections: { choices: { label: string }[] }[]) =>
	sections.map((s) => s.choices.map((c) => c.label));

describe('shownSections', () => {
	it('shows the common choices of a long section, then the current one, and folds the others', () => {
		const common = ['go', 'node.js'];
		const [section] = shownSections(runtimes, common, null, []);
		expect(section).toMatchObject({ total: 7, long: true });
		expect(labels([section])).toEqual([['Go', 'Node.js']]);
		expect(labels(shownSections(runtimes, common, 'rust', []))).toEqual([
			['Go', 'Node.js', 'Rust']
		]);
		// Unfolded, the common ones stay on top.
		expect(labels(shownSections(runtimes, common, 'rust', [undefined]))).toEqual([
			['Go', 'Node.js', 'Spring Boot', 'Bun', 'Python', 'Rust', 'Café']
		]);
	});

	it('shows a short section whole, and unfolds one section at a time', () => {
		const [a, b] = ['Frameworks', 'Services'].map((group) =>
			named(['One', 'Two', 'Three', 'Four', 'Five', 'Six'], group)
		);
		const sections = shownSections([...a, ...short, ...b], ['one'], null, ['Services']);
		expect(sections.map((s) => [s.group, s.choices.length, s.long])).toEqual([
			['Frameworks', 1, true],
			['Products', 2, false],
			['Services', 6, true]
		]);
	});

	it('searches a long section by name, folded or not, ignoring case and accents', () => {
		const search = (query: string) =>
			labels(shownSections([...runtimes, ...short], ['go'], null, [], { '': query }));
		expect(search('  PYT ')).toEqual([['Python'], ['Caddy', 'GitHub']]);
		expect(search('cafe')[0]).toEqual(['Café']);
		// The section stays, to say that nothing matches.
		expect(search('cobol')).toEqual([[], ['Caddy', 'GitHub']]);
		expect(search('  ')[0]).toEqual(['Go']);
	});
});

describe('groupedChoices', () => {
	it('cuts choices into their sections, in the order they first appear', () => {
		const list = [
			{ id: 'next', group: 'Frameworks' },
			{ id: 'caddy', group: 'Products' },
			{ id: 'nest', group: 'Frameworks' }
		];
		expect(groupedChoices(list).map((s) => [s.group, s.choices.map((c) => c.id)])).toEqual([
			['Frameworks', ['next', 'nest']],
			['Products', ['caddy']]
		]);
		const plain: { id: string; group?: string }[] = [{ id: 'a' }, { id: 'b' }];
		expect(groupedChoices(plain)).toEqual([{ group: undefined, choices: plain }]);
	});
});
