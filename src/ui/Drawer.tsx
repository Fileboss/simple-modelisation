import { useEffect, type ReactNode } from 'react';
import { strings } from './strings';

type Props = {
	title: string;
	onClose: () => void;
	/** Rises higher than the default 60 % of the screen (the SQL). */
	tall?: boolean;
	children: ReactNode;
};

/**
 * A panel rising from the bottom of a small screen, over the canvas. Escape closes it, and
 * a focus it held goes back to the button that opened it.
 */
export function Drawer({ title, onClose, tall, children }: Props) {
	useEffect(() => {
		const opener = document.activeElement;
		return () => {
			// Closed from inside: its focused element is gone, the focus with it.
			const lost = document.activeElement === null || document.activeElement === document.body;
			if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus();
		};
	}, []);
	return (
		<section
			className={`drawer ${tall ? 'drawer-tall' : ''}`}
			aria-label={title}
			onKeyDown={(e) => {
				if (e.key === 'Escape' && !e.defaultPrevented) {
					e.preventDefault();
					onClose();
				}
			}}
		>
			<header className="drawer-bar">
				<h2>{title}</h2>
				<button className="drawer-close" aria-label={strings.drawer.close} onClick={onClose}>
					×
				</button>
			</header>
			<div className="drawer-body">{children}</div>
		</section>
	);
}
