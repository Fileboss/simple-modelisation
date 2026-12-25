import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { strings } from './strings';
import { isTypingTarget } from './typing';

type Props = {
	title: string;
	onClose: () => void;
	/** Rises higher than the default 60 % of the screen (the SQL). */
	tall?: boolean;
	children: ReactNode;
};

/**
 * A panel rising from the bottom of a small screen, over the canvas. It takes the focus when
 * it opens, so that Escape closes it at once; a focus it held goes back to what opened it.
 */
export function Drawer({ title, onClose, tall, children }: Props) {
	const section = useRef<HTMLElement>(null);
	// Taken at the first render: by a second run of the effect (StrictMode), the focus is here.
	const [opener] = useState(() => document.activeElement);
	useEffect(() => {
		section.current?.focus({ preventScroll: true });
		return () => {
			// Closed from inside: its focused element is gone, the focus with it.
			const lost = document.activeElement === null || document.activeElement === document.body;
			if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus();
		};
	}, [opener]);
	return (
		<section
			ref={section}
			className={`drawer ${tall ? 'drawer-tall' : ''}`}
			aria-label={title}
			tabIndex={-1}
			onKeyDown={(e) => {
				if (e.key !== 'Escape' || e.defaultPrevented) return;
				e.preventDefault();
				// In a field, Escape first leaves it, which saves what was typed; once more, it closes.
				if (isTypingTarget(e.target)) section.current?.focus({ preventScroll: true });
				else onClose();
			}}
		>
			<header className="drawer-bar">
				<h2>{title}</h2>
				<button className="drawer-close" aria-label={strings.drawer.close} onClick={onClose}>
					<Icon name="remove" size={20} />
				</button>
			</header>
			<div className="drawer-body">{children}</div>
		</section>
	);
}
