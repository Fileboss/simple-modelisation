import { NOTE_ITEM } from '../canvas/palette-drag';
import { PaletteItem } from '../canvas/PaletteItem';
import { GesturesHint } from '../canvas/GesturesHint';
import { HelpHeading } from '../ui/HelpHeading';
import { strings } from '../ui/strings';
import { COMPONENT_TYPES, ZONE_ITEM } from './catalog';
import { GenericIcon } from './ComponentIcon';

export function SystemPalette() {
	return (
		<aside className="palette">
			<HelpHeading title={strings.system.palette}>
				<p>{strings.system.paletteHint}</p>
				<GesturesHint />
			</HelpHeading>
			{COMPONENT_TYPES.map((info) => (
				<PaletteItem
					key={info.type}
					item={info.type}
					picture={<GenericIcon type={info.type} color={info.color} size={24} />}
					label={info.label}
				/>
			))}
			<PaletteItem
				item={ZONE_ITEM}
				picture={
					<svg className="zone-icon" viewBox="0 0 24 24">
						<rect x="2.5" y="4.5" width="19" height="15" rx="2" />
					</svg>
				}
				label={strings.system.zone}
			/>
			<PaletteItem
				item={NOTE_ITEM}
				picture={<span className="palette-note" />}
				label={strings.note.title}
			/>
		</aside>
	);
}
