import { READABLE_TYPES } from '@simple-modelisation/model/project.ts';

/** What a link between two elements of an MCD makes: an Association, a Leg, or what a View reads. */
export type McdLink = 'association' | 'leg' | 'read';

/**
 * Entity to Entity makes an Association; an Association and an Entity, a Leg (N-ary from
 * three); a View and what it reads, the link, whichever comes first; anything else, nothing.
 */
export function mcdLink(from: string | undefined, to: string | undefined): McdLink | null {
	if (from === 'view' && READABLE_TYPES.includes(to ?? '')) return 'read';
	if (to === 'view' && READABLE_TYPES.includes(from ?? '')) return 'read';
	if (from === 'entity' && to === 'entity') return 'association';
	if (from === 'association' && to === 'entity') return 'leg';
	if (from === 'entity' && to === 'association') return 'leg';
	return null;
}
