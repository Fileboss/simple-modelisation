/**
 * Whether a key event goes to a field the user types in: shortcuts leave those
 * alone. A checkbox or a radio button keeps the focus once clicked, and takes no text.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
	const element = target as HTMLElement | null;
	if (!element?.closest) return false;
	return (
		element.isContentEditable ||
		Boolean(
			element.closest(
				'input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable], [role="textbox"]'
			)
		)
	);
}
