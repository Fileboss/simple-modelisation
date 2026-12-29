import { useRef } from 'react';
import type { ConnectionEdge } from '@simple-modelisation/model/project.ts';
import {
	closeGaps,
	MAX_STEP,
	MAX_STEPS,
	nextStep,
	parseSteps,
	shiftOthers,
	stepsText
} from '@simple-modelisation/model/steps.ts';
import { useCanvas } from '../canvas/canvas-context';
import { PanelField } from '../canvas/PanelField';
import { HelpHeading } from '../ui/HelpHeading';
import { strings } from '../ui/strings';

/** The Steps of a Connection, and what keeps the Diagram's journey in order around them. */
export function StepsField({ connection }: { connection: ConnectionEdge }) {
	const { project, diagramId } = useCanvas();
	const all = project.connectionSteps(diagramId);
	const steps = connection.steps ?? [];
	const next = nextStep(all);
	// Null: another Connection has one of its numbers, and there is no room to shift.
	const shifted = shiftOthers(all, connection.id);
	const hasGaps = closeGaps(all).size > 0;
	// Pressing the button first saves what was being typed, which changes the next
	// number: the one added is the one that was read on the button.
	const pressed = useRef<number | null>(null);
	/** One undo step of its own. */
	const change = (run: () => void) => {
		project.stopCapturing();
		run();
		project.stopCapturing();
	};
	return (
		<>
			<HelpHeading level={3} title={strings.steps.title}>
				<p>{strings.steps.hint}</p>
			</HelpHeading>
			<PanelField
				name="connection-steps"
				value={stepsText(steps)}
				placeholder="1, 4"
				allowBlank
				normalize={normalized}
				onChange={(text) =>
					change(() => project.setConnectionSteps(diagramId, connection.id, parseSteps(text) ?? []))
				}
			/>
			<button
				className="panel-action"
				disabled={next === null || steps.length >= MAX_STEPS}
				onPointerDown={() => (pressed.current = next)}
				onClick={(event) => {
					// A key gives no pointer down (its detail is 0): what an unfinished press left is not for it.
					const added = event.detail === 0 ? next : (pressed.current ?? next);
					pressed.current = null;
					if (added === null) return;
					change(() => project.setConnectionSteps(diagramId, connection.id, [...steps, added]));
				}}
			>
				{strings.steps.add(next ?? MAX_STEP)}
			</button>
			{/* Both stay in place once there are Steps: a click must not land beside a button that moved. */}
			{all.size > 0 && (
				<>
					<button
						className="panel-action"
						title={shifted ? strings.steps.shiftHint : strings.steps.noRoom(MAX_STEP)}
						disabled={!shifted?.size}
						onClick={() => change(() => project.shiftOtherSteps(diagramId, connection.id))}
					>
						{strings.steps.shift}
					</button>
					{!shifted && <p className="panel-hint">{strings.steps.noRoom(MAX_STEP)}</p>}
					<button
						className="panel-action"
						title={strings.steps.closeGapsHint}
						disabled={!hasGaps}
						onClick={() => change(() => project.closeStepGaps(diagramId))}
					>
						{strings.steps.closeGaps}
					</button>
				</>
			)}
		</>
	);
}

/** Steps as the field shows them once saved; null for another text. */
function normalized(text: string): string | null {
	const steps = parseSteps(text);
	return steps && stepsText(steps);
}
