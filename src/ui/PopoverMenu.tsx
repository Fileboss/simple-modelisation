import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { menuPlace } from './menu-place';

type Props = {
	/** What the button shows. */
	trigger: ReactNode;
	/** The button's name when it shows no text, also its tooltip. */
	label?: string;
	className?: string;
	/** Opens nothing for now; the button keeps the focus it has. */
	disabled?: boolean;
	/**
	 * Buttons: a click on one closes the menu, unless it stops the event. One marked
	 * `data-first-focus` takes the focus when the menu opens (the safe answer to a question).
	 */
	children: ReactNode;
};

/**
 * A button and the menu it opens, a native popover: shown over everything, wherever the
 * button is, closed by Escape or a click elsewhere. Each opening starts its content afresh.
 */
export function PopoverMenu({ trigger, label, className, disabled, children }: Props) {
	const id = useId();
	const button = useRef<HTMLButtonElement>(null);
	const menu = useRef<HTMLDivElement>(null);
	const [closings, setClosings] = useState(0);

	// Placed once, when it opens: it does not follow its button.
	useEffect(() => {
		const close = (event: Event) => {
			if (event.target instanceof Node && menu.current?.contains(event.target)) return;
			menu.current?.hidePopover();
		};
		window.addEventListener('scroll', close, true);
		window.addEventListener('resize', close);
		return () => {
			window.removeEventListener('scroll', close, true);
			window.removeEventListener('resize', close);
		};
	}, []);

	return (
		<>
			<button
				ref={button}
				type="button"
				className={className}
				aria-disabled={disabled}
				popoverTarget={disabled ? undefined : id}
				aria-label={label}
				title={label}
			>
				{trigger}
			</button>
			<div
				ref={menu}
				id={id}
				popover="auto"
				className="popover-menu"
				onBeforeToggle={(e) => {
					if (e.newState !== 'open' || !button.current) return;
					const place = menuPlace(button.current.getBoundingClientRect(), window.innerWidth);
					Object.assign(e.currentTarget.style, place);
				}}
				onToggle={(e) => {
					if (e.newState === 'closed') setClosings((n) => n + 1);
					else e.currentTarget.querySelector<HTMLElement>('[data-first-focus]')?.focus();
				}}
				onClick={() => menu.current?.hidePopover()}
			>
				<MenuContent key={closings}>{children}</MenuContent>
			</div>
		</>
	);
}

/** Keyed by the menu: its children lose their state when it closes. */
const MenuContent = ({ children }: { children: ReactNode }) => children;
