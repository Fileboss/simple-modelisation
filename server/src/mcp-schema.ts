import { z } from 'zod';

/**
 * An object of arguments that refuses the ones it does not know, at the top of
 * a tool or inside an argument: dropped in silence, a misnamed field would
 * leave the agent sure of a change that never happened.
 */
export function strict<Shape extends z.ZodRawShape>(shape: Shape) {
	return z.strictObject(shape, {
		error: (issue) =>
			issue.code === 'unrecognized_keys'
				? `Unknown argument ${issue.keys.map((key) => `"${key}"`).join(', ')}. Accepted: ${Object.keys(shape).join(', ')}`
				: undefined
	});
}
