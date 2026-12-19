import { describe, expect, it } from 'vitest';
import { menuPlace } from './menu-place';

describe('menuPlace', () => {
	it('opens under the button, towards the middle of the window', () => {
		expect(menuPlace({ left: 100, right: 124, bottom: 90 }, 1000)).toEqual({
			top: '94px',
			left: '100px',
			right: 'auto'
		});
		expect(menuPlace({ left: 900, right: 924, bottom: 90 }, 1000)).toEqual({
			top: '94px',
			left: 'auto',
			right: '76px'
		});
	});

	it('stays off the sides for a button partly out of sight', () => {
		expect(menuPlace({ left: -30, right: 40, bottom: 90 }, 1000).left).toBe('8px');
		expect(menuPlace({ left: 980, right: 1050, bottom: 90 }, 1000).right).toBe('8px');
	});
});
