import { use, type ReactNode } from 'react';
import { strings } from '../ui/strings';
import { PlaceContext, useCanvas } from './canvas-context';
import { armPaletteItem, endPaletteDrag, startPaletteDrag, useArmedItem } from './palette-drag';

type Props = { item: string; picture: ReactNode; label: string };

/**
 * One palette item: dragged onto the canvas; clicked or tapped to arm it, then
 * placed by a click on the canvas (a second one on the item disarms); or, from
 * the keyboard and screen readers, placed at once in the middle of the view.
 */
export function PaletteItem({ item, picture, label }: Props) {
	const { diagramId } = useCanvas();
	const place = use(PlaceContext);
	const current = useArmedItem();
	const armed = current?.item === item && current.diagramId === diagramId;
	const placeNow = () => {
		armPaletteItem(null);
		place(item);
	};
	return (
		// Not a <button>: Firefox does not drag one.
		<div
			className="palette-item option"
			draggable
			role="button"
			tabIndex={0}
			aria-pressed={armed}
			title={strings.canvas.paletteItemHint}
			onDragStart={(e) => {
				armPaletteItem(null);
				startPaletteDrag(e, item);
			}}
			onDragEnd={endPaletteDrag}
			// A click without a pointer (`detail` 0) comes from a screen reader.
			onClick={(e) =>
				e.detail === 0 ? placeNow() : armPaletteItem(armed ? null : { item, diagramId })
			}
			onKeyDown={(e) => {
				if (e.key !== 'Enter' && e.key !== ' ') return;
				e.preventDefault();
				if (!e.repeat) placeNow();
			}}
		>
			<span className="palette-picture" aria-hidden="true">
				{picture}
			</span>
			{label}
		</div>
	);
}
