import { describe, expect, it } from 'vitest';
import { closeGaps, nextStep, parseSteps, readSteps, shiftOthers, stepsText } from './steps.ts';

const steps = (all: Record<string, number[]>) => new Map(Object.entries(all));
const after = (all: Record<string, number[]>, changed: Map<string, number[]> | null) =>
	changed && { ...all, ...Object.fromEntries(changed) };

describe('Steps', () => {
	it.each([
		['1, 4', [1, 4]],
		[' 4;1  4 ', [1, 4]],
		['', []],
		['0', null],
		['100', null],
		['1.5', null],
		['-1', null],
		['first', null],
		['1 2 3 4 5 6 7 8 9', null]
	])('reads %j as typed', (text, expected) => {
		expect(parseSteps(text)).toEqual(expected);
	});

	it('leaves out what is no Step in a file', () => {
		expect(readSteps([4, '2', 1, 1, 0, 2.5, 100, null])).toEqual([1, 4]);
		for (const none of [[], ['x'], 3, '1', null, undefined])
			expect(readSteps(none)).toBeUndefined();
		expect(stepsText([1, 4])).toBe('1, 4');
		expect(stepsText(undefined)).toBe('');
	});

	it('gives the next number, until the last', () => {
		expect(nextStep(steps({}))).toBe(1);
		expect(nextStep(steps({ a: [1, 4], b: [2] }))).toBe(5);
		expect(nextStep(steps({ a: [99] }))).toBeNull();
	});

	it('inserts by moving the others up from the number shared', () => {
		const one = { a: [1, 4], b: [2], c: [3], new: [2] };
		expect(after(one, shiftOthers(steps(one), 'new'))).toEqual({
			a: [1, 5],
			b: [3],
			c: [4],
			new: [2]
		});
		const two = { a: [1], b: [2], c: [3], d: [4], e: [5], new: [3, 5] };
		expect(after(two, shiftOthers(steps(two), 'new'))).toEqual({
			a: [1],
			b: [2],
			c: [4],
			d: [6],
			e: [7],
			new: [3, 5]
		});
		expect(shiftOthers(steps({ a: [1], new: [2] }), 'new')?.size).toBe(0);
		expect(shiftOthers(steps({ a: [2], b: [99], new: [2] }), 'new')).toBeNull();
	});

	it('closes gaps, keeping parallel Steps', () => {
		const all = { a: [2, 7], b: [4], c: [4], d: [9] };
		expect(after(all, closeGaps(steps(all)))).toEqual({ a: [1, 3], b: [2], c: [2], d: [4] });
		expect(closeGaps(steps({ a: [1], b: [1, 2] })).size).toBe(0);
	});
});
