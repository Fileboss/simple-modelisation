import { describe, expect, it } from 'vitest';
import { ArrowRun } from './arrow-run';

describe('a run of arrow presses', () => {
	it('keeps moving what the first press settled, until a pause', () => {
		const run = new ArrowRun();
		expect(run.press(0, 'zone', () => new Set(['zone', 'inside']))).toEqual({
			moving: new Set(['zone', 'inside']),
			isNew: true
		});
		// The Zone is now over another element.
		const passing = () => new Set(['zone', 'inside', 'passed over']);
		expect(run.press(400, 'zone', passing)).toEqual({
			moving: new Set(['zone', 'inside']),
			isNew: false
		});
		expect(run.press(800, 'zone', passing).isNew).toBe(false);
		expect(run.press(1400, 'zone', passing)).toEqual({ moving: passing(), isNew: true });
	});

	it('starts afresh on another selection, or after another change', () => {
		const run = new ArrowRun();
		run.press(0, 'a', () => new Set(['a']));
		expect(run.press(10, 'b', () => new Set(['b']))).toEqual({
			moving: new Set(['b']),
			isNew: true
		});
		run.end();
		expect(run.press(20, 'b', () => new Set(['b'])).isNew).toBe(true);
	});
});
