import { ANCHORS, type Anchor } from '@simple-modelisation/model/anchors.ts';
import {
	isPerson,
	takesHosting,
	takesProvider,
	takesRuntime
} from '@simple-modelisation/model/component-types.ts';
import { useCanvas } from '../canvas/canvas-context';
import type { Selection } from '../canvas/DiagramCanvas';
import { inheritedProvider } from './inherited-provider';
import { PanelField } from '../canvas/PanelField';
import { DISK_KINDS, FLOWS, JOB_KINDS } from '@simple-modelisation/model/project.ts';
import { runsOn, skinRuntimes } from '@simple-modelisation/model/skins.ts';
import { JOB_KIND_GLYPHS } from '@simple-modelisation/model/looks.ts';
import { FLOW_COLORS } from '@simple-modelisation/model/looks.ts';
import type {
	ComponentNode,
	ComponentType,
	ConnectionEdge,
	Runtime,
	ZoneNode
} from '@simple-modelisation/model/project.ts';
import { HelpHeading } from '../ui/HelpHeading';
import { LineGlyph } from '../ui/LineGlyph';
import { StepsField } from './StepsField';
import { strings } from '../ui/strings';
import {
	COMMON_RUNTIMES,
	commonSkins,
	COMPONENT_TYPES,
	componentTypeInfo,
	findRuntime,
	findSkin,
	RUNTIME_CHOICES
} from './catalog';
import { ChoiceGrid } from './ChoiceGrid';
import { GenericIcon, SkinLogo } from './ComponentIcon';
import { ChoiceRow } from './ChoiceRow';
import { HostingRow } from './HostingPicker';
import { ProviderPicker } from './ProviderPicker';

export function SystemPanel({ selection }: { selection: Selection }) {
	const { project, diagramId } = useCanvas();

	if (selection.node?.type === 'component') {
		const component = selection.node as ComponentNode;
		const info = componentTypeInfo(component.componentType);
		const current = findSkin(component.componentType, component.skin);
		const runtime = findRuntime(component.runtime);
		const choose = (skin: string | null) => {
			project.stopCapturing();
			project.setSkin(diagramId, component.id, skin);
		};
		const type = component.componentType;
		const names = (runtimes: readonly string[]) => runtimes.map((r) => findRuntime(r)?.name ?? r);
		// What the Skin runs on: null when it says nothing, empty when it takes no Runtime.
		const ranOn = skinRuntimes(type, current?.id);
		// A Skin that takes no Runtime hides the section, unless an older file left one to clear.
		const showsRuntime = takesRuntime(type) && (ranOn?.length !== 0 || Boolean(runtime));
		// A Skin that takes no Runtime goes with any: choosing it clears the Runtime all the same.
		const skinFit = runtime && {
			fits: (id: string) => !skinRuntimes(type, id)?.length || runsOn(type, id, runtime.id),
			why: (id: string) =>
				strings.runtime.skinOff(names(skinRuntimes(type, id) ?? []), runtime.name),
			nothing: strings.runtime.noneRuns(runtime.name)
		};
		// A Skin that takes no Runtime fits none: one left by an older file can only be cleared
		// without losing the Skin.
		const runtimeFit = current &&
			ranOn && {
				fits: (id: string) => runsOn(type, current.id, id),
				why: () =>
					ranOn.length
						? strings.runtime.runtimeOff(current.name, names(ranOn))
						: strings.runtime.takesNone(current.name),
				nothing: strings.runtime.noneFits(current.name)
			};
		return (
			<>
				<h2>{info.label}</h2>
				<PanelField
					name="component-name"
					label={strings.panel.name}
					value={component.name}
					onChange={(name) => project.renameNode(diagramId, component.id, name)}
				/>
				<label className="panel-field">
					<span>{strings.panel.type}</span>
					<select
						value={component.componentType}
						onChange={(e) => {
							project.stopCapturing();
							project.setComponentType(diagramId, component.id, e.target.value as ComponentType);
						}}
					>
						{COMPONENT_TYPES.map((t) => (
							<option key={t.type} value={t.type}>
								{t.label}
							</option>
						))}
					</select>
				</label>
				{component.componentType === 'job' && (
					<>
						<HelpHeading level={3} title={strings.jobKind.title}>
							<p>{strings.jobKind.hint}</p>
						</HelpHeading>
						<ChoiceRow
							label={strings.jobKind.title}
							unset={strings.jobKind.unset}
							choices={JOB_KINDS.map((kind) => ({
								value: kind,
								label: strings.jobKind.names[kind],
								icon: <LineGlyph path={JOB_KIND_GLYPHS[kind]} size={16} />
							}))}
							current={component.jobKind}
							onChoose={(kind) => {
								project.stopCapturing();
								project.setJobKind(diagramId, component.id, kind);
							}}
						/>
					</>
				)}
				{/* Only a Service or a Job has a Runtime: what runs its code on the server. */}
				{showsRuntime && (
					<>
						<HelpHeading level={3} title={strings.runtime.title}>
							<p>{strings.runtime.hint}</p>
						</HelpHeading>
						<ChoiceGrid
							key={`${component.id}:runtime`}
							none={{
								label: strings.runtime.unset,
								icon: <GenericIcon type={info.type} color={info.color} />
							}}
							choices={RUNTIME_CHOICES.map((runtime) => ({
								id: runtime.id,
								label: runtime.name,
								icon: <SkinLogo skin={runtime} />
							}))}
							common={COMMON_RUNTIMES}
							current={runtime?.id}
							fit={runtimeFit || undefined}
							onChoose={(runtime) => {
								project.stopCapturing();
								project.setRuntime(diagramId, component.id, runtime as Runtime | null);
							}}
						/>
					</>
				)}
				{takesHosting(component.componentType) && (
					<>
						<h3>{strings.hosting.title}</h3>
						<HostingRow componentId={component.id} current={component.hosting} />
					</>
				)}
				{/* An External service is its own provider. */}
				{takesProvider(component.componentType) && component.hosting !== 'external' && (
					<>
						<h3>{strings.provider.title}</h3>
						<ProviderPicker
							key={component.id}
							nodeId={component.id}
							current={component.provider}
							inherited={inheritedProvider(component)}
						/>
					</>
				)}
				{component.componentType === 'disk' && (
					<>
						<h3>{strings.disk.title}</h3>
						<ChoiceRow
							label={strings.disk.title}
							unset={strings.disk.unset}
							choices={DISK_KINDS.map((kind) => ({ value: kind, label: strings.disk.names[kind] }))}
							current={component.diskKind}
							onChoose={(kind) => {
								project.stopCapturing();
								project.setDiskKind(diagramId, component.id, kind);
							}}
						/>
					</>
				)}
				{/* Disks have no Skins: their kind is not a product. */}
				{info.skins.length > 0 && (
					<>
						{/* A Person's Skins are roles. */}
						<h3>{isPerson(info.type) ? strings.system.role : strings.system.skin}</h3>
						{/* Keyed by Component and type: each list starts folded, its search empty. */}
						<ChoiceGrid
							key={`${component.id}:${info.type}`}
							none={{
								label: strings.system.generic,
								icon: <GenericIcon type={info.type} color={info.color} />
							}}
							choices={info.skins.map((skin) => ({
								id: skin.id,
								label: skin.name,
								icon: <SkinLogo skin={skin} />,
								group: skin.group,
								keywords: skin.keywords
							}))}
							common={commonSkins(info.type)}
							current={current?.id}
							onChoose={choose}
							fit={skinFit || undefined}
						/>
					</>
				)}
			</>
		);
	}

	if (selection.node?.type === 'zone') {
		const zone = selection.node as ZoneNode;
		return (
			<>
				<HelpHeading title={strings.system.zone}>
					<p>{strings.system.zoneHint}</p>
				</HelpHeading>
				<PanelField
					name="zone-name"
					label={strings.panel.name}
					value={zone.name}
					onChange={(name) => project.renameNode(diagramId, zone.id, name)}
				/>
				<HelpHeading level={3} title={strings.provider.title}>
					<p>{strings.provider.zoneHint}</p>
				</HelpHeading>
				<ProviderPicker
					key={zone.id}
					nodeId={zone.id}
					current={zone.provider}
					inherited={inheritedProvider(zone)}
				/>
			</>
		);
	}

	if (selection.edge?.type === 'connection') {
		const connection = selection.edge as ConnectionEdge;
		return (
			<>
				<h2>{strings.system.connection}</h2>
				<PanelField
					name="connection-label"
					label={strings.panel.label}
					value={connection.label}
					placeholder="HTTP, gRPC…"
					allowBlank
					onChange={(label) => project.setEdgeLabel(diagramId, connection.id, label)}
				/>
				{connection.labelPosition !== undefined && (
					<button
						className="panel-action"
						onClick={() => {
							project.stopCapturing();
							project.setLabelPosition(diagramId, connection.id, null);
						}}
					>
						{strings.connection.automaticLabel}
					</button>
				)}
				<StepsField connection={connection} />
				<HelpHeading level={3} title={strings.connection.call}>
					<p>{strings.connection.asynchronousHint}</p>
				</HelpHeading>
				<ChoiceRow
					label={strings.connection.call}
					unset={strings.connection.synchronous}
					unsetIcon={<LineSample />}
					choices={[
						{ value: 'async', label: strings.connection.asynchronous, icon: <LineSample dashed /> }
					]}
					current={connection.async === true ? 'async' : undefined}
					onChoose={(choice) => {
						project.stopCapturing();
						project.setConnectionAsync(diagramId, connection.id, choice === 'async');
					}}
				/>
				<HelpHeading level={3} title={strings.flow.title}>
					<p>{strings.flow.hint}</p>
				</HelpHeading>
				<ChoiceRow
					label={strings.flow.title}
					unset={strings.flow.unset}
					choices={FLOWS.map((flow) => ({
						value: flow,
						label: strings.flow.names[flow],
						color: FLOW_COLORS[flow]
					}))}
					current={connection.flow}
					onChoose={(flow) => {
						project.stopCapturing();
						project.setConnectionFlow(diagramId, connection.id, flow);
					}}
				/>
				<h3>{strings.connection.endsTitle}</h3>
				<AnchorPicker connection={connection} end="source" />
				<AnchorPicker connection={connection} end="target" />
			</>
		);
	}

	return <p className="panel-hint">{strings.system.panelHint}</p>;
}

/** How a Connection's line looks: solid, or dashed when asynchronous. */
function LineSample({ dashed = false }: { dashed?: boolean }) {
	return (
		<svg width="26" height="8" aria-hidden="true">
			<path
				d="M0 4 H26"
				stroke="currentColor"
				strokeWidth="2"
				strokeDasharray={dashed ? '6 4' : undefined}
			/>
		</svg>
	);
}

/** Where an end of a Connection is attached to its Component. */
function AnchorPicker({
	connection,
	end
}: {
	connection: ConnectionEdge;
	end: 'source' | 'target';
}) {
	const { project, diagramId } = useCanvas();
	const componentId = connection[end];
	const name = String(project.nodes(diagramId).find((n) => n.id === componentId)?.name ?? '');
	return (
		<label className="panel-field">
			<span>{strings.connection.ends[end](name)}</span>
			<select
				value={(end === 'source' ? connection.sourceAnchor : connection.targetAnchor) ?? ''}
				onChange={(e) => {
					const anchor = (e.currentTarget.value || null) as Anchor | null;
					project.stopCapturing();
					project.attachConnection(diagramId, connection.id, end, componentId, anchor);
					project.stopCapturing();
				}}
			>
				<option value="">{strings.connection.automaticEnd}</option>
				{ANCHORS.map((anchor) => (
					<option key={anchor} value={anchor}>
						{strings.connection.anchors[anchor]}
					</option>
				))}
			</select>
		</label>
	);
}
