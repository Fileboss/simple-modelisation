import type { ReactNode } from 'react';
import { strings } from './strings';

/** An add button's label: shown with a "+" icon, read out as "Add …". */
export function AddLabel({ children }: { children: ReactNode }) {
	return (
		<>
			<span aria-hidden="true">+ </span>
			<span className="visually-hidden">{strings.add} </span>
			{children}
		</>
	);
}
