// Per-browser preferences, never stored in the Project. Blocked storage (private
// browsing, a policy) reads as the default and forgets changes at reload.

/** A stored on/off preference; `byDefault` (on) until one is stored. */
export function readFlag(key: string, byDefault = true): boolean {
	try {
		const stored = localStorage.getItem(key);
		return byDefault ? stored !== 'false' : stored === 'true';
	} catch {
		return byDefault;
	}
}

export function saveFlag(key: string, value: boolean): void {
	try {
		localStorage.setItem(key, String(value));
	} catch {
		// Blocked storage: the choice lasts until the page reloads.
	}
}
