/** The generic roles of a Component, in the palette's order. Its own module, so skins.ts and project.ts need not import each other. */
export const COMPONENT_TYPE_IDS = [
	'person',
	'client',
	'service',
	'job',
	'database',
	'cache',
	'queue',
	'gateway',
	'storage',
	'disk'
] as const;
export type ComponentType = (typeof COMPONENT_TYPE_IDS)[number];

/** How a type this version does not know (a newer file or peer) is drawn. */
export const FALLBACK_COMPONENT_TYPE: ComponentType = 'client';

/** What runs code has a Runtime: a Service, a Job. */
export const takesRuntime = (type: unknown) => type === 'service' || type === 'job';

/**
 * Whether the Runtime is a badge rather than the Component's logo: beside a
 * Skin, and always on a Job, which would otherwise look just like a Service.
 */
export const isRuntimeBadge = (type: unknown, hasSkin: boolean) => hasSkin || type === 'job';

/** Someone, not software: no Hosting, no Provider, drawn as a silhouette. */
export const isPerson = (type: unknown) => type === 'person';
