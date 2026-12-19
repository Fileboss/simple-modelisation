/** Between a menu and its button, and at least between it and the window's sides, in pixels. */
const GAP = 4;
const EDGE = 8;

/**
 * Where a menu opens under its button, as fixed CSS offsets: from the button's left
 * edge, or its right one in the right half of the window, so that it stays inside.
 */
export function menuPlace(
	button: { left: number; right: number; bottom: number },
	windowWidth: number
): { top: string; left: string; right: string } {
	const top = `${button.bottom + GAP}px`;
	return (button.left + button.right) / 2 < windowWidth / 2
		? { top, left: `${Math.max(EDGE, button.left)}px`, right: 'auto' }
		: { top, left: 'auto', right: `${Math.max(EDGE, windowWidth - button.right)}px` };
}
