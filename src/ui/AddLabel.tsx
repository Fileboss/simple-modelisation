import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { strings } from './strings';

/** An add button's label: shown with a "+" icon, read out as "Add …". */
export function AddLabel({ children }: { children: ReactNode }) {
	return (
		<>
			<Icon name="add" />
			<span className="visually-hidden">{strings.add} </span>
			{children}
		</>
	);
}
