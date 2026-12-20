import { ANCHORS, type Anchor } from '@simple-modelisation/model/anchors.ts';
import { isPerson, takesRuntime } from '@simple-modelisation/model/component-types.ts';
import { useCanvas } from '../canvas/canvas-context';
import type { Selection } from '../canvas/DiagramCanvas';
import { inheritedProvider } from './inherited-provider';
import { PanelField } from '../canvas/PanelField';
import { DISK_KINDS, FLOWS } from '@simple-modelisation/model/project.ts';
import { FLOW_COLORS } from '@simple-modelisation/model/looks.ts';
import type {
	ComponentNode,
	ComponentType,
	ConnectionEdge,
	Runtime,
	ZoneNode
} from '@simple-modelisation/model/project.ts';
import { HelpHeading } from '../ui/HelpHeading';
import { strings } from '../ui/strings';
import {
	COMPONENT_TYPES,
	componentTypeInfo,
	findRuntime,
	findSkin,
	RECOMMENDED_RUNTIMES,
	recommendedSkins,
	RUNTIME_CHOICES
} from './catalog';
import { ChoiceGrid } from './ChoiceGrid';
import { GenericIcon, SkinLogo } from './ComponentIcon';
import { ChoiceRow } from './ChoiceRow';
import { HostingPicker } from './HostingPicker';
import { ProviderPicker } from './ProviderPicker';

export function SystemPanel({ selection }: { selection: Selection }) {
	const { project, diagramId } = useCanvas();

	if (selection.node?.type === 'component') {
		const component = selection.node as ComponentNode;
		const info = componentTypeInfo(component.componentType);
		const current = findSkin(component.componentType, component.skin);
		const choose = (skin: string | null) => {
			project.stopCapturing();
			project.setSkin(diagramId, component.id, skin);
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
				{/* Only a Service or a Job has a Runtime: what runs its code on the server. */}
				{takesRuntime(component.componentType) && (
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
							recommended={RECOMMENDED_RUNTIMES}
							current={findRuntime(component.runtime)?.id}
							onChoose={(runtime) => {
								project.stopCapturing();
								project.setRuntime(diagramId, component.id, runtime as Runtime | null);
							}}
						/>
					</>
				)}
				{/* Someone runs on no infrastructure: no Hosting, no Provider. */}
				{!isPerson(component.componentType) && (
					<>
						<h3>{strings.hosting.title}</h3>
						<HostingPicker labelled componentId={component.id} current={component.hosting} />
						{/* An External service is its own provider. */}
						{component.hosting !== 'external' && (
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
						{/* Keyed by Component and type: each list starts folded, without search. */}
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
								group: skin.group
							}))}
							recommended={recommendedSkins(info.type)}
							current={current?.id}
							onChoose={choose}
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
				<AnchorPicker connection={connection} end="source" />
				<AnchorPicker connection={connection} end="target" />
				<label className="panel-check" title={strings.connection.asynchronousHint}>
					<input
						type="checkbox"
						name="connection-async"
						checked={connection.async === true}
						onChange={(e) => {
							project.stopCapturing();
							project.setConnectionAsync(diagramId, connection.id, e.currentTarget.checked);
						}}
					/>
					{strings.connection.asynchronous}
				</label>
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
			</>
		);
	}

	return <p className="panel-hint">{strings.system.panelHint}</p>;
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
