import { describe, expect, it } from 'vitest';
import { strings } from '../ui/strings';
import { componentTypeInfo, recommendedSkins } from './catalog';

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

	it('recommends only Skins the type has', () => {
		const ids = componentTypeInfo('service').skins.map((s) => s.id);
		expect(ids).toEqual(expect.arrayContaining([...recommendedSkins('service')]));
	});
});
