import type { Hosting } from '@simple-modelisation/model/project.ts';
import { useCanvas } from '../canvas/canvas-context';
import { strings } from '../ui/strings';
import { ChoiceRow } from './ChoiceRow';
import { HOSTING_LOOKS } from './hosting-catalog';
import { HostingIcon } from './HostingIcon';

type Props = { componentId: string; current: Hosting | null | undefined };

function useChooseHosting(componentId: string) {
	const { project, diagramId } = useCanvas();
	return (hosting: Hosting | null) => {
		project.stopCapturing();
		project.setHosting(diagramId, componentId, hosting);
	};
}

const Unset = ({ size }: { size: number }) => (
	<span className="badge-unset" style={{ width: size, height: size }} aria-hidden="true" />
);

/** Where a Component runs, in the properties: icons and names. */
export function HostingRow({ componentId, current }: Props) {
	return (
		<ChoiceRow
			stacked
			label={strings.hosting.title}
			unset={strings.hosting.unset}
			unsetIcon={<Unset size={18} />}
			choices={HOSTING_LOOKS.map((look) => ({
				value: look.hosting,
				label: look.label,
				icon: <HostingIcon look={look} size={18} />
			}))}
			current={current ?? undefined}
			onChoose={useChooseHosting(componentId)}
		/>
	);
}

/** The same over the Component, as icons; "Not specified" (or the current one again) clears it. */
export function HostingPicker({ componentId, current }: Props) {
	const choose = useChooseHosting(componentId);
	return (
		<div className="hosting-picker" role="group" aria-label={strings.hosting.title}>
			<button
				className="nodrag hosting-choice option"
				title={strings.hosting.unset}
				aria-label={strings.hosting.unset}
				aria-pressed={!current}
				onClick={() => choose(null)}
			>
				<Unset size={18} />
			</button>
			{HOSTING_LOOKS.map((look) => {
				const isCurrent = look.hosting === current;
				return (
					<button
						key={look.hosting}
						className="nodrag hosting-choice option"
						title={isCurrent ? `${look.label} · ${strings.hosting.clear}` : look.label}
						aria-label={look.label}
						aria-pressed={isCurrent}
						onClick={() => choose(isCurrent ? null : look.hosting)}
					>
						<HostingIcon look={look} size={18} />
					</button>
				);
			})}
		</div>
	);
}
