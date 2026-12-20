import { afterEach, describe, expect, it, vi } from 'vitest';
import { readExportOptions, saveExportOptions } from './export-preference';

describe('export preference', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('is a Legend on white until chosen otherwise, then what was chosen', () => {
		const stored: Record<string, string> = {};
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => stored[key] ?? null,
			setItem: (key: string, value: string) => (stored[key] = value)
		});
		expect(readExportOptions()).toEqual({ legend: true, transparent: false });
		saveExportOptions({ legend: false, transparent: true });
		expect(readExportOptions()).toEqual({ legend: false, transparent: true });
	});

	it('is the default when storage is blocked', () => {
		const blocked = () => {
			throw new Error('blocked');
		};
		vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
		saveExportOptions({ legend: false, transparent: true });
		expect(readExportOptions()).toEqual({ legend: true, transparent: false });
	});
});
