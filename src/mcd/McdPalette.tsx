import { AREA_LOOKS } from '@simple-modelisation/model/looks.ts';
import { useCanvas } from '../canvas/canvas-context';
import { AREA_ITEM, NOTE_ITEM } from '../canvas/palette-drag';
import { PaletteItem } from '../canvas/PaletteItem';
import { GesturesHint } from '../canvas/GesturesHint';
import { HelpHeading } from '../ui/HelpHeading';
import { Segmented } from '../ui/Segmented';
import { strings } from '../ui/strings';
import { useProjectVersion } from '../app/project-hooks';
import { setNotation, setTypesShown, useNotation, useTypesShown } from './notation';

export function McdPalette() {
	const { project, diagramId } = useCanvas();
	const notation = useNotation(diagramId);
	const typesShown = useTypesShown(diagramId);
	// Shared with every Participant, unlike the Notation: the positions it produces are.
	useProjectVersion(project);
	const direction = project.diagram(diagramId)?.tidyDirection ?? 'horizontal';
	return (
		<aside className="palette">
			<h2>{strings.mcd.notation}</h2>
			<Segmented
				label={strings.mcd.notation}
				choices={(['merise', 'uml'] as const).map((value) => ({
					value,
					label: strings.mcd.notations[value]
				}))}
				current={notation}
				onChoose={(value) => setNotation(diagramId, value)}
			/>
			{/* UML always writes the Data types. */}
			{notation === 'merise' && (
				<label className="panel-check">
					<input
						type="checkbox"
						checked={typesShown}
						onChange={(e) => setTypesShown(diagramId, e.currentTarget.checked)}
					/>
					{strings.mcd.showTypes}
				</label>
			)}
			<h2>{strings.mcd.tidyDirection}</h2>
			<Segmented
				label={strings.mcd.tidyDirection}
				choices={(['horizontal', 'vertical'] as const).map((value) => ({
					value,
					label: strings.mcd.tidyDirections[value]
				}))}
				current={direction}
				onChoose={(value) => project.setTidyDirection(diagramId, value)}
			/>
			<HelpHeading title={strings.mcd.palette}>
				<p>{strings.mcd.paletteHint}</p>
				<GesturesHint />
			</HelpHeading>
			<PaletteItem
				item="entity"
				picture={<span className="palette-entity" />}
				label={strings.mcd.entity}
			/>
			<PaletteItem
				item="view"
				picture={<span className="palette-view" />}
				label={strings.view.title}
			/>
			<PaletteItem
				item={NOTE_ITEM}
				picture={<span className="palette-note" />}
				label={strings.note.title}
			/>
			<PaletteItem
				item={AREA_ITEM}
				picture={
					<span
						className="palette-area"
						style={{ background: AREA_LOOKS.blue.fill, borderColor: AREA_LOOKS.blue.edge }}
					/>
				}
				label={strings.area.title}
			/>
		</aside>
	);
}
