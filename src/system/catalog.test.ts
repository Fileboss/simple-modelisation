import { describe, expect, it } from 'vitest';
import { strings } from '../ui/strings';
import {
	COMMON_RUNTIMES,
	commonSkins,
	COMPONENT_TYPES,
	componentTypeInfo,
	RUNTIME_CHOICES
} from './catalog';
import { groupedChoices, MOST_SHOWN } from './choice-grid';
import { COMMON_PROVIDERS, PROVIDER_LOOKS } from './provider-catalog';

describe('the Skins a picker offers', () => {
	it("puts a Service's in three sections, and leaves the other types' in one", () => {
		const { frameworks, products, saas } = strings.system.skinGroups;
		const group = (type: 'service' | 'job', id: string) =>
			componentTypeInfo(type).skins.find((s) => s.id === id)!.group;
		expect(group('service', 'nextjs')).toBe(frameworks);
		expect(group('service', 'vaultwarden')).toBe(products);
		expect(group('service', 'stripe')).toBe(saas);
		expect(group('job', 'celery')).toBeUndefined();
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
