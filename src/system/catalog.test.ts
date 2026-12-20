import { describe, expect, it } from 'vitest';
import type { ComponentType } from '@simple-modelisation/model/project.ts';
import { strings } from '../ui/strings';
import {
	COMMON_RUNTIMES,
	commonSkins,
	COMPONENT_TYPES,
	componentTypeInfo,
	RUNTIME_CHOICES
} from './catalog';
import { groupedChoices, MOST_SHOWN, shownSections } from './choice-grid';
import { COMMON_PROVIDERS, PROVIDER_LOOKS } from './provider-catalog';

describe('the Skins a picker offers', () => {
	it("puts a Service's in three sections, a Database's in two, and the other types' in one", () => {
		const { frameworks, products, saas, kinds } = strings.system.skinGroups;
		const group = (type: ComponentType, id: string) =>
			componentTypeInfo(type).skins.find((s) => s.id === id)!.group;
		expect(group('service', 'nextjs')).toBe(frameworks);
		expect(group('service', 'vaultwarden')).toBe(products);
		expect(group('service', 'stripe')).toBe(saas);
		expect(group('database', 'graph')).toBe(kinds);
		expect(group('database', 'neo4j')).toBe(products);
		expect(group('job', 'celery')).toBeUndefined();
	});

	it('finds a Database by its kind as by its name', () => {
		const skins = componentTypeInfo('database').skins.map((s) => ({ ...s, label: s.name }));
		const { products } = strings.system.skinGroups;
		const found = (query: string) =>
			shownSections(skins, [], null, [], { [products]: query })
				.find((s) => s.group === products)!
				.choices.map((c) => c.id);
		expect(found('graph')).toEqual(['neo4j']);
		expect(found('Time ser')).toEqual(['influxdb', 'timescale']);
		expect(found('time-series')).toEqual(['influxdb', 'timescale']);
		expect(found('full text')).toContain('elasticsearch');
		expect(found('metrics')).toEqual(['influxdb', 'timescale']);
		expect(found('warehouse')).toContain('snowflake');
		expect(found('sql')).toEqual(expect.arrayContaining(['postgresql', 'oracle']));
		// "nosql" holds "sql", but a document database is not one.
		expect(found('sql')).not.toContain('mongodb');
		expect(found('mongo')).toEqual(['mongodb']);
	});

	it('gives every Database Skin a color that reads on white', () => {
		const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
		const luminance = (color: string) =>
			[0.2126, 0.7152, 0.0722].reduce(
				(sum, weight, i) =>
					sum + weight * channel(parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16) / 255),
				0
			);
		for (const { name, color } of componentTypeInfo('database').skins) {
			expect(1.05 / (luminance(color) + 0.05), name).toBeGreaterThan(3);
		}
	});

	it('names the most common choices of every section too long to show whole', () => {
		const lists: { choices: { id: string; group?: string }[]; common: readonly string[] }[] = [
			...COMPONENT_TYPES.map((t) => ({ choices: t.skins, common: commonSkins(t.type) })),
			{ choices: RUNTIME_CHOICES, common: COMMON_RUNTIMES },
			{ choices: PROVIDER_LOOKS.map((l) => ({ id: l.provider })), common: COMMON_PROVIDERS }
		];
		for (const { choices, common } of lists) {
			for (const section of groupedChoices(choices)) {
				if (section.choices.length <= MOST_SHOWN) continue;
				const shown = section.choices.filter((c) => common.includes(c.id));
				expect(shown, section.choices[0].id).toHaveLength(MOST_SHOWN);
			}
		}
	});
});
