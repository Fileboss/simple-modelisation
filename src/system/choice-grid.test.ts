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

describe('shownSections, with choices ruled out by the other choice made', () => {
	const fits = (id: string) => ['spring boot', 'go', 'python', 'café', 'github'].includes(id);

	it('puts those that fit first in a short section, the others after', () => {
		const sections = shownSections(short, [], null, [], {}, (id) => id === 'github');
		expect(labels(sections)).toEqual([['GitHub', 'Caddy']]);
		expect(sections[0]).toMatchObject({ fitting: 1, long: false });
	});

	it('folds a long section to its common ones that fit, others that fit taking the room left', () => {
		const common = ['node.js', 'go', 'bun'];
		expect(labels(shownSections(runtimes, common, null, [], {}, fits))).toEqual([
			['Go', 'Spring Boot', 'Python']
		]);
		// The current one shows even when it does not fit, as one from an older file.
		expect(labels(shownSections(runtimes, common, 'rust', [], {}, fits))[0]).toContain('Rust');
		expect(labels(shownSections(runtimes, common, null, [undefined], {}, fits))).toEqual([
			['Go', 'Spring Boot', 'Python', 'Café', 'Node.js', 'Bun', 'Rust']
		]);
		const searched = shownSections(runtimes, common, null, [], { '': 'o' }, fits);
		expect(labels(searched)).toEqual([['Spring Boot', 'Go', 'Python', 'Node.js']]);
	});

	it('counts none that fit in a section where nothing does', () => {
		const [section] = shownSections(runtimes, ['go'], null, [], {}, () => false);
		expect(section).toMatchObject({ fitting: 0, total: 7, choices: [] });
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
