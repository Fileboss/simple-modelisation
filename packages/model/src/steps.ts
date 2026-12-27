/**
 * The Steps of a Connection: the numbers at which the Diagram's journey goes
 * through it. Two Connections with the same one are gone through in parallel.
 */
export const MAX_STEP = 99;
/** How many Steps one Connection takes. */
export const MAX_STEPS = 8;

/** Each Connection's Steps, by its id. */
export type StepsById = ReadonlyMap<string, readonly number[]>;

const isStep = (value: unknown): value is number =>
	Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_STEP;

/** The Steps in what a file or a peer wrote, sorted, each once; undefined without any. */
export function readSteps(value: unknown): number[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const steps = [...new Set(value.filter(isStep))].sort((a, b) => a - b).slice(0, MAX_STEPS);
	return steps.length > 0 ? steps : undefined;
}

/** Steps as shown and typed: "1, 4". */
export const stepsText = (steps: readonly number[] | undefined): string => (steps ?? []).join(', ');

/** The Steps typed in `text`, none when it is blank; null when it is anything else. */
export function parseSteps(text: string): number[] | null {
	const words = text.split(/[\s,;]+/).filter(Boolean);
	const steps = words.map((word) => (/^\d+$/.test(word) ? Number(word) : NaN));
	if (!steps.every(isStep) || new Set(steps).size > MAX_STEPS) return null;
	return readSteps(steps) ?? [];
}

/** The number after the journey's last Step; null when there is none left. */
export function nextStep(all: StepsById): number | null {
	const next = Math.max(0, ...[...all.values()].flat()) + 1;
	return next <= MAX_STEP ? next : null;
}

/**
 * Makes room for the Steps of the Connection `id`: at each one another
 * Connection has too, the others' go up by one from there on. Gives the Steps
 * that change, none when it shares none; null when one would pass MAX_STEP.
 */
export function shiftOthers(all: StepsById, id: string): Map<string, number[]> | null {
	const others = new Map([...all].filter(([other]) => other !== id));
	const changed = new Map<string, number[]>();
	for (const own of all.get(id) ?? []) {
		if (![...others.values()].some((steps) => steps.includes(own))) continue;
		for (const [other, steps] of others) {
			if (!steps.some((step) => step >= own)) continue;
			const moved = steps.map((step) => (step >= own ? step + 1 : step));
			if (moved.some((step) => step > MAX_STEP)) return null;
			others.set(other, moved);
			changed.set(other, moved);
		}
	}
	return changed;
}

/** Numbers the journey from 1 without a gap, parallel Steps kept; gives the Steps that change. */
export function closeGaps(all: StepsById): Map<string, number[]> {
	const used = [...new Set([...all.values()].flat())].sort((a, b) => a - b);
	const rank = new Map(used.map((step, i) => [step, i + 1]));
	const changed = new Map<string, number[]>();
	for (const [id, steps] of all) {
		const closed = steps.map((step) => rank.get(step)!);
		if (closed.some((step, i) => step !== steps[i])) changed.set(id, closed);
	}
	return changed;
}
