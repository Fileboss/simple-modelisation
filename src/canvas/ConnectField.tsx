import { useState } from 'react';
import { strings } from '../ui/strings';

type Props = {
	/** What the selected element can be linked to. */
	choices: { id: string; label: string }[];
	onConnect: (id: string) => void;
};

/**
 * Links the selected element to another, chosen in a list: what a drag between
 * the two does, for the keyboard. A button makes the link, not the list: on some
 * systems a list changes at each arrow key.
 */
export function ConnectField({ choices, onConnect }: Props) {
	const [picked, setPicked] = useState('');
	if (choices.length === 0) return null;
	// The one picked may be gone, deleted by a peer.
	const current = choices.some((c) => c.id === picked) ? picked : choices[0].id;
	return (
		<div className="connect-field">
			<label className="panel-field">
				<span>{strings.panel.connectTo}</span>
				<select name="connect-to" value={current} onChange={(e) => setPicked(e.target.value)}>
					{choices.map((c) => (
						<option key={c.id} value={c.id}>
							{c.label}
						</option>
					))}
				</select>
			</label>
			<button onClick={() => onConnect(current)}>{strings.panel.connect}</button>
		</div>
	);
}
