import { LineGlyph } from './LineGlyph';

const PATHS = {
	back: 'M19 12H5M11 6l-6 6 6 6',
	menu: 'M4 7h16M4 12h16M4 17h16',
	undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H9',
	redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h5',
	left: 'M15 6l-6 6 6 6',
	right: 'M9 6l6 6-6 6',
	down: 'M6 9l6 6 6-6',
	more: 'M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
	add: 'M12 5v14M5 12h14',
	moveUp: 'M12 19V5M6 11l6-6 6 6',
	moveDown: 'M12 5v14M6 13l6 6 6-6',
	remove: 'M6 6l12 12M18 6L6 18',
	info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8h.01',
	properties: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4v6M8 14v6',
	warning: 'M12 4L2.5 20h19zM12 10v4M12 17h.01'
};

/** An icon of a button, in the color of its text; the button or the text beside it has the name. */
export function Icon({ name, size = 16 }: { name: keyof typeof PATHS; size?: number }) {
	return (
		<span className="icon">
			<LineGlyph path={PATHS[name]} size={size} />
		</span>
	);
}
