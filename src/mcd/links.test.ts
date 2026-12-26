import { describe, expect, it } from 'vitest';
import { mcdLink } from './links';

describe('what a link in an MCD makes', () => {
	it.each([
		['entity', 'entity', 'association'],
		['association', 'entity', 'leg'],
		['entity', 'association', 'leg'],
		['view', 'entity', 'read'],
		['association', 'view', 'read'],
		['view', 'view', 'read'],
		['association', 'association', null],
		['note', 'entity', null],
		['cif', 'entity', null],
		[undefined, 'entity', null]
	])('%s to %s: %s', (from, to, made) => expect(mcdLink(from, to)).toBe(made));
});
