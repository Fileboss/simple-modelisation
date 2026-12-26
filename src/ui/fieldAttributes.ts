import type { strings } from './strings';

/** The form names of the fields a name or a label is written in. */
export type FieldName = keyof typeof strings.fields;

/**
 * The attributes of a field holding a name or a code (an Entity, an Attribute, a SQL
 * check): no spell check, autocorrect, capitals or autofill, which would underline or
 * change `user_id`. A label written as prose keeps the spell check.
 */
export function fieldAttributes(name: string, prose = false) {
	return {
		name,
		autoComplete: 'off',
		spellCheck: prose,
		autoCapitalize: prose ? undefined : 'none',
		autoCorrect: prose ? undefined : 'off'
	} as const;
}
