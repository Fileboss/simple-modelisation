import { useEffect, type RefObject } from 'react';

/**
 * Closes a `<details>` menu on a pointer down outside it or on Escape; a focus inside the
 * menu goes back to its `<summary>`, rather than to the page.
 */
export function useMenuDismiss(menu: RefObject<HTMLDetailsElement | null>) {
	useEffect(() => {
		const close = (e: Event) => {
			const details = menu.current;
			if (!details?.open) return;
			const isEscape = e instanceof KeyboardEvent && e.key === 'Escape';
			// Escape closes one thing at a time: a popover opened from the menu goes first.
			if (isEscape && details.querySelector(':popover-open')) return;
			if (!isEscape && (e instanceof KeyboardEvent || details.contains(e.target as Node))) return;
			const hadFocus = details.contains(document.activeElement);
			details.open = false;
			if (isEscape && hadFocus) details.querySelector('summary')?.focus();
		};
		document.addEventListener('pointerdown', close);
		document.addEventListener('keydown', close);
		return () => {
			document.removeEventListener('pointerdown', close);
			document.removeEventListener('keydown', close);
		};
	}, [menu]);
}
