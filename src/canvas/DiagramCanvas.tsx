import { pasteable } from '@simple-modelisation/model/project.ts';
import { twinPositions, type TwinPosition } from '@simple-modelisation/model/mcd-drawing.ts';
import { NotePanel } from './NoteNode';
import {
	Background,
	ConnectionMode,
	PanOnScrollMode,
	ControlButton,
	Controls,
	NodeChangeset,
	ReactFlow,
	ReactFlowProvider,
	useOptionsStore,
	useReactFlow,
	useViewportStore,
	type Edge,
	type EdgeChangeset,
	type EdgeTypes,
	type Node,
	type NodeTypes,
	ViewportPortal
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ComponentType,
	type CSSProperties,
	type DragEvent,
	type KeyboardEvent as ReactKeyboardEvent,
	type MouseEvent as ReactMouseEvent
} from 'react';
import type {
	Diagram,
	DiagramEdge,
	DiagramNode,
	NoteNode,
	Point,
	ProjectDocument,
	Route
} from '@simple-modelisation/model/project.ts';
import {
	reportPresence,
	useCursorReporter,
	usePresence,
	useRemoteSelections
} from '../presence/presence-context';
import { RemoteCursors } from '../presence/RemoteCursors';
import {
	estimatedSize,
	layoutDiagram,
	layoutFingerprint,
	noteWidth
} from '@simple-modelisation/model/layout.ts';
import { areasInOrder } from '@simple-modelisation/model/areas.ts';
import { zoneContent, zoneParents } from '@simple-modelisation/model/zones.ts';
import { strings } from '../ui/strings';
import { useTransientNote } from '../ui/transient-note';
import { prefersReducedMotion, useCoarsePointer, useSmallScreen } from '../ui/media';
import { Drawer } from '../ui/Drawer';
import { Icon } from '../ui/Icon';
import { downloadBlob } from '../ui/download';
import { CanvasContext, PlaceContext } from './canvas-context';
import { ConnectField } from './ConnectField';
import { freePlace } from './free-place';
import { rasterizeSvg } from './export-image';
import { registerExporter, type ExportOptions } from './exporter';
import type { Layout } from './layout';
import type { Box } from './geometry';
import { carryOver } from './carry-over';
import { edgeLabel, nodeLabel } from './element-names';
import type { Size } from '@simple-modelisation/model/layout.ts';
import { useSnapGestures } from './use-snap-gestures';
import { ArrowRun } from './arrow-run';
import { LongPress } from './long-press';
import {
	isSidesShortcut,
	readSidesOpen,
	saveSidesOpen,
	toggledSides,
	type Side,
	type SidesOpen
} from './side-panels';
import { isTypingTarget, isUndoKey } from '../ui/typing';
import { isCanvasClipboard, selectionShortcut, withSelection } from './selection';
import {
	clipBounds,
	copyElements,
	readClip,
	type Clip
} from '@simple-modelisation/model/clipboard.ts';
import {
	AREA_ITEM,
	armedPaletteItem,
	armPaletteItem,
	draggedPaletteItem,
	endPaletteDrag,
	onArmedChange,
	PALETTE_MIME,
	useArmedItem
} from './palette-drag';

/** The selected elements a Participant shows others, at most (Presence is bounded). */
const MAX_SHARED_SELECTION = 500;

export type Selection = { node?: DiagramNode; edge?: DiagramEdge };

/** Where an edge sits among the edges joining the same two nodes, for drawing them apart. */
export type { TwinPosition };

/** Set on an edge another Participant selected: its color. */
export type RemoteHighlight = { remoteColor?: string };

/** What makes one Diagram kind: its nodes, edges, palette, properties panel and gestures. */
export type CanvasKind = {
	nodeTypes: NodeTypes;
	edgeTypes: EdgeTypes;
	Palette: ComponentType;
	Panel: ComponentType<{ selection: Selection }>;
	/**
	 * Adjusts what is drawn (positions, edge data) without touching the
	 * document: the MCD's UML Notation. A hook, called on every render.
	 */
	useLayout: () => Layout;
	/**
	 * Adds to each node what it shows but does not store (a Component's
	 * Provider taken from its Zone), each time the document changes.
	 */
	derive?: (nodes: DiagramNode[]) => DiagramNode[];
	/**
	 * Draws the Diagram as plain SVG (its SVG and PNG exports, the zip), at the
	 * sizes the canvas measured; a node `measured` has no size for gets the
	 * kind's own estimate.
	 */
	drawSvg: (
		diagramId: string,
		nodes: DiagramNode[],
		edges: DiagramEdge[],
		measured: (node: DiagramNode) => { width: number; height: number } | undefined,
		options: ExportOptions
	) => string;
	/**
	 * Shown under the canvas (the MCD's MLD and SQL); in a drawer on a small
	 * screen, `embedded` then, under the button named `footerLabel`.
	 */
	Footer?: ComponentType<{ diagram: Diagram; embedded?: boolean }>;
	footerLabel?: string;
	/** Adds a palette item with its top-left corner at x, y; the new element's id. */
	drop: (
		project: ProjectDocument,
		diagramId: string,
		item: string,
		x: number,
		y: number
	) => string | undefined;
	/** The size and name a palette item is previewed with while it is dragged over the canvas. */
	dropPreview: (item: string) => { width: number; height: number; label: string };
	/** Whether an element of one type can be linked to another one, for the panel's "Connect to". */
	canConnect: (from: string, to: string) => boolean;
	/** Links two elements; the id of what to select next, so that its properties show. */
	connect: (
		project: ProjectDocument,
		diagramId: string,
		source: string,
		target: string
	) => string | null | void;
};

type Props = { project: ProjectDocument; diagram: Diagram; kind: CanvasKind };

export function DiagramCanvas(props: Props) {
	const context = useMemo(
		() => ({ project: props.project, diagramId: props.diagram.id }),
		[props.project, props.diagram.id]
	);
	return (
		<CanvasContext value={context}>
			<ReactFlowProvider>
				{/* Keyed by Diagram: the kind's hooks (useLayout) must not change on one instance. */}
				<Canvas key={props.diagram.id} {...props} />
			</ReactFlowProvider>
		</CanvasContext>
	);
}

/**
 * One Diagram on a React Flow canvas (ADR 0002). Positions and selection live
 * in local state while dragging; the Project document stays the source of truth.
 */
function Canvas({ project, diagram, kind }: Props) {
	const { screenToFlowPosition, fitView, getNodes, getZoom, setCenter } = useReactFlow();
	const flowRef = useRef<HTMLDivElement>(null);
	const coarsePointer = useCoarsePointer();
	// On a small screen the palette, the panel and the footer are drawers, one open at a time.
	const smallScreen = useSmallScreen();
	const [drawer, setDrawer] = useState<'palette' | 'panel' | 'footer' | null>(null);
	const toggleDrawer = (name: NonNullable<typeof drawer>) =>
		setDrawer((open) => (open === name ? null : name));
	// On a wide screen the palette and the panel fold into rails, to see more of the Diagram.
	const [sides, setSides] = useState<SidesOpen>(readSidesOpen);
	useEffect(() => saveSidesOpen(sides), [sides]);
	const toggleSide = (side: Side) => setSides((open) => ({ ...open, [side]: !open[side] }));
	useEffect(() => {
		// The drawers of a small screen have their own buttons.
		if (smallScreen) return;
		const onKey = (e: KeyboardEvent) => {
			// Not behind an open menu, which has the keyboard (a disclosure in a panel does not).
			const openMenu = 'details[open]:not(.disclosure), .context-menu';
			if (!isSidesShortcut(e) || document.querySelector(openMenu)) return;
			e.preventDefault();
			setSides(toggledSides);
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [smallScreen]);
	// A tapped palette item waits for a tap on the canvas, the palette's drawer out of the way.
	const armedItem = useArmedItem();
	const armed = armedItem?.diagramId === diagram.id ? armedItem.item : null;
	useEffect(
		() =>
			onArmedChange(() => {
				if (armedPaletteItem()?.diagramId === diagram.id) setDrawer(null);
			}),
		[diagram.id]
	);
	useEffect(() => () => armPaletteItem(null), []);
	useEffect(() => {
		if (!armed) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') armPaletteItem(null);
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [armed]);

	// A short message over the canvas: the clipboard was refused, Tidy up failed.
	const [note, showNote] = useTransientNote();
	// What the keyboard did, for screen readers.
	const [announcement, setAnnouncement] = useState({ text: '', turn: 0 });
	// The same words again are a new announcement.
	const announce = (text: string) => setAnnouncement(({ turn }) => ({ text, turn: turn + 1 }));

	// Fit once the tidied positions have reached React Flow, not before.
	const [fitPending, setFitPending] = useState(false);

	// Tidy up: arrange the whole Diagram along its links with the sizes drawn, as one undo step.
	const tidying = useRef(false);
	const tidyUp = async () => {
		if (tidying.current) return;
		tidying.current = true;
		try {
			const measured = new Map(getNodes().map((n) => [n.id, n.measured]));
			// The positions are shared by every Notation: never smaller than either draws a box.
			const sizeOf = (node: DiagramNode) => {
				const size = measured.get(node.id);
				const guess = estimatedSize(node);
				return {
					width: Math.max(size?.width ?? 0, guess.width),
					height: Math.max(size?.height ?? 0, guess.height)
				};
			};
			// The layout is asynchronous: if the Diagram changed meanwhile (here or by a
			// peer), lay it out again rather than overwrite the change.
			for (let attempt = 0; attempt < 3; attempt++) {
				const nodes = project.nodes(diagram.id);
				const edges = project.edges(diagram.id);
				// Read now: a peer may have changed it since this Diagram was drawn.
				const direction = () => project.diagram(diagram.id)?.tidyDirection ?? 'horizontal';
				const before = layoutFingerprint(nodes, edges, direction());
				const { positions, routes, zoneSizes } = await layoutDiagram(
					nodes,
					edges,
					sizeOf,
					diagram.kind,
					direction()
				);
				const now = layoutFingerprint(
					project.nodes(diagram.id),
					project.edges(diagram.id),
					direction()
				);
				if (now !== before) continue;
				project.arrange(diagram.id, positions, routes, zoneSizes);
				setFitPending(true);
				return;
			}
			showNote(strings.canvas.tidyUpOvertaken);
		} catch (error) {
			console.error('Tidy up failed', error);
			showNote(strings.canvas.tidyUpFailed);
		} finally {
			tidying.current = false;
		}
	};

	const toNodes = useCallback((): Node[] => {
		const all = project.nodes(diagram.id);
		// Zones under everything else, each under the Zones it holds; low enough that
		// React Flow's +1000 for a selected node keeps a Zone under the Components.
		const zones = all.filter((n) => n.type === 'zone');
		const parents = zoneParents(zones, estimatedSize);
		const depth = (id: string) => {
			let count = 0;
			for (let at = parents.get(id); at; at = parents.get(at)) count++;
			return count;
		};
		// Areas under everything, the bigger under the smaller.
		const areas = new Map(areasInOrder(all).map((area, rank) => [area.id, rank]));
		return (kind.derive?.(all) ?? all).map((n): Node => {
			const node = {
				id: n.id,
				type: n.type,
				position: { x: n.x, y: n.y },
				data: n,
				ariaLabel: nodeLabel(n)
			};
			// The sizes the user gives, set here so that a resize shows live and ends on them.
			const size = { width: n.width as number, height: n.height as number };
			switch (n.type) {
				case 'area':
					// Far enough apart that React Flow's +1000 for a selected Area does not put it
					// over the others.
					return {
						...node,
						...size,
						zIndex: (areas.get(n.id)! - areas.size) * 2000 - 1000,
						dragHandle: '.area-grip'
					};
				case 'zone':
					return { ...node, ...size, zIndex: depth(n.id) - 2000, dragHandle: '.zone-title' };
				case 'note':
					return { ...node, width: noteWidth(n) };
				default:
					return node;
			}
		});
	}, [project, diagram.id, kind]);
	const toEdges = useCallback((): Edge[] => {
		const all = project.edges(diagram.id);
		// Edges joining the same two nodes (a reflexive Association's Legs) are drawn apart.
		const twins = twinPositions(all);
		const names = new Map(project.nodes(diagram.id).map((n) => [n.id, String(n.name ?? '')]));
		return all.map((e) => ({
			id: e.id,
			type: e.type,
			source: e.source,
			target: e.target,
			ariaLabel: edgeLabel(e, (id) => names.get(id) ?? ''),
			data: { ...e, ...twins.get(e.id)! }
		}));
	}, [project, diagram.id]);

	const [nodes, setNodes] = useState(toNodes);
	// Framed on what it holds when it opens. An empty Diagram is framed when content
	// first arrives from a peer or an agent, but not around a first element dropped
	// here: that would move it away from the pointer.
	const [frameOnOpen] = useState(() => nodes.length > 0);
	const framed = useRef(frameOnOpen);
	const [edges, setEdges] = useState(toEdges);

	// The nodes being dragged here, and those a dragged Zone carries, until the drop.
	const inMotion = useRef<ReadonlySet<string>>(new Set());
	// The node resized here, given by the snapping set up below.
	const resizing = useRef<() => string | null>(() => null);
	useEffect(() => {
		const sync = () => {
			setNodes((previous) =>
				carryOver(previous, toNodes(), {
					moving: inMotion.current,
					resizing: resizing.current()
				})
			);
			setEdges((previous) => carryOver(previous, toEdges()));
		};
		sync();
		return project.subscribe(sync);
	}, [project, toNodes, toEdges]);

	useEffect(() => {
		if (!fitPending) return;
		const frame = requestAnimationFrame(() => {
			void fitView({ duration: prefersReducedMotion() ? 0 : 300, maxZoom: 1 });
			setFitPending(false);
		});
		return () => cancelAnimationFrame(frame);
	}, [fitPending, nodes, fitView]);

	// Export: the whole Diagram as its kind draws it, one PNG at a time.
	const exportBusy = useRef(false);
	useEffect(
		() =>
			registerExporter(async (format, options) => {
				if (exportBusy.current) return false;
				// The kind's plain SVG, at the sizes React Flow measured (the model's guess otherwise);
				// its PNG is that SVG rasterized, so both formats show the same image.
				const nodes = project.nodes(diagram.id);
				if (nodes.length === 0) return false;
				const sizes = new Map(getNodes().map((n) => [n.id, n.measured]));
				const svg = kind.drawSvg(
					diagram.id,
					nodes,
					project.edges(diagram.id),
					(node) => {
						const size = sizes.get(node.id);
						return size?.width && size.height
							? { width: size.width, height: size.height }
							: undefined;
					},
					options
				);
				if (format === 'svg') {
					downloadBlob(`${diagram.name}.svg`, new Blob([svg], { type: 'image/svg+xml' }));
					return true;
				}
				exportBusy.current = true;
				try {
					downloadBlob(`${diagram.name}.png`, await rasterizeSvg(svg));
					return true;
				} finally {
					exportBusy.current = false;
				}
			}),
		[diagram.name, kind, project, diagram.id, getNodes]
	);

	const onResized = useCallback(
		(id: string, box: Box, type: string) => {
			// A Note's height follows its text: only its side and width are kept.
			if (type === 'note') project.setNoteWidth(diagram.id, id, box.x, box.width);
			else if (type === 'area') project.setAreaBox(diagram.id, id, box);
			else project.setZoneBox(diagram.id, id, box);
		},
		[project, diagram.id]
	);
	const snapping = useSnapGestures(edges, onResized);
	useEffect(() => {
		resizing.current = snapping.resizing;
	}, [snapping.resizing]);

	// Dragging a Zone takes along what it holds when the drag starts.
	const carried = useRef<{ zones: Map<string, Point>; content: Map<string, Point> } | null>(null);
	const onNodeDragStart = (dragged: Node[]) => {
		project.stopCapturing();
		const moving = new Set(dragged.map((n) => n.id));
		inMotion.current = moving;
		const zones = dragged.filter((n) => n.type === 'zone');
		if (zones.length === 0) {
			snapping.beginDrag(dragged.map((n) => n.id));
			return;
		}
		// At the model's sizes, as Tidy up and agents see it.
		const all = new Map(project.nodes(diagram.id).map((n) => [n.id, n]));
		const parents = zoneParents([...all.values()], estimatedSize);
		const content = new Map<string, Point>();
		for (const zone of zones) {
			for (const id of zoneContent(parents, zone.id)) {
				const node = all.get(id);
				if (node && !moving.has(id)) content.set(id, { x: node.x, y: node.y });
			}
		}
		carried.current = {
			zones: new Map(zones.map((z) => [z.id, z.data as DiagramNode])),
			content
		};
		inMotion.current = new Set([...moving, ...content.keys()]);
		snapping.beginDrag(
			dragged.map((n) => n.id),
			content.keys()
		);
	};
	const onNodeDrag = (dragged: Node[]) => {
		const carry = carried.current;
		if (!carry || carry.content.size === 0) return;
		const zone = dragged.find((n) => carry.zones.has(n.id));
		if (!zone) return;
		// The content follows the Zone where it is drawn, snapped.
		const at = snapping.draggedAt(zone.id) ?? zone.position;
		const start = carry.zones.get(zone.id)!;
		const dx = at.x - start.x;
		const dy = at.y - start.y;
		setNodes((current) =>
			current.map((n) => {
				const from = carry.content.get(n.id);
				return from ? { ...n, position: { x: from.x + dx, y: from.y + dy } } : n;
			})
		);
	};
	const onNodeDragStop = (dragged: Node[]) => {
		// Saved where it is drawn, snapped.
		const moves = dragged.map((n) => ({ id: n.id, ...(snapping.draggedAt(n.id) ?? n.position) }));
		const zoneAt = (id: string, fallback: Point) => snapping.draggedAt(id) ?? fallback;
		const carry = carried.current;
		carried.current = null;
		const zone = carry && dragged.find((n) => carry.zones.has(n.id));
		if (carry && zone) {
			const start = carry.zones.get(zone.id)!;
			const at = zoneAt(zone.id, zone.position);
			const dx = at.x - start.x;
			const dy = at.y - start.y;
			for (const [id, from] of carry.content) moves.push({ id, x: from.x + dx, y: from.y + dy });
		}
		snapping.endDrag();
		// Saved, the document draws them again.
		inMotion.current = new Set();
		project.moveNodes(diagram.id, moves);
	};

	const { snapChanges } = snapping;
	const onNodesChange = useCallback(
		(changes: NodeChangeset) => {
			const snapped = new NodeChangeset(snapChanges(changes.toArray()));
			setNodes((current) => snapped.applyTo(current));
		},
		[setNodes, snapChanges]
	);
	const onEdgesChange = useCallback(
		(changes: EdgeChangeset) => setEdges((current) => changes.applyTo(current)),
		[setEdges]
	);

	// Presence: share the pointer and the selection; outline what others selected.
	const { awareness } = usePresence();
	const cursor = useCursorReporter();
	// Bounded: the server closes a connection whose Presence passes 64 KB.
	const selectionKey = JSON.stringify(
		[...nodes, ...edges]
			.filter((e) => e.selected)
			.map((e) => e.id)
			.slice(0, MAX_SHARED_SELECTION)
	);
	useEffect(() => {
		reportPresence(awareness, { selection: JSON.parse(selectionKey) as string[] });
	}, [awareness, selectionKey]);
	const remoteSelections = useRemoteSelections(diagram.id);
	const shownNodes = useMemo(
		() =>
			nodes.map((n) => {
				const color = remoteSelections.get(n.id);
				if (!color) return n;
				// The node's own box draws the outline, so it follows its shape (see .remote-selected).
				const style = { ...n.style, '--remote-color': color } as CSSProperties;
				return { ...n, className: `${n.className ?? ''} remote-selected`, style };
			}),
		[nodes, remoteSelections]
	);
	const shownEdges = useMemo(
		() =>
			edges.map((e) => {
				const color = remoteSelections.get(e.id);
				return color ? { ...e, data: { ...e.data, remoteColor: color } } : e;
			}),
		[edges, remoteSelections]
	);

	const layout = kind.useLayout();
	const drawn = useMemo(() => {
		// A box being dragged leaves its stored routes behind: draw those edges the default
		// way, before the kind's drawing step (which places labels along the routes).
		// Edges whose two ends move alike (a Zone and its content) keep their route, shifted.
		const moving = new Map<string, Point>();
		for (const n of shownNodes) {
			const stored = n.data as DiagramNode;
			const offset = { x: n.position.x - stored.x, y: n.position.y - stored.y };
			if (offset.x !== 0 || offset.y !== 0) moving.set(n.id, offset);
		}
		const edges =
			moving.size === 0
				? shownEdges
				: shownEdges.map((e) => {
						const source = moving.get(e.source) ?? { x: 0, y: 0 };
						const target = moving.get(e.target) ?? { x: 0, y: 0 };
						if (!moving.has(e.source) && !moving.has(e.target)) return e;
						const points = (e.data as Route | undefined)?.points;
						const together = source.x === target.x && source.y === target.y;
						return {
							...e,
							data: {
								...e.data,
								points:
									together && points
										? points.map((p) => ({ x: p.x + source.x, y: p.y + source.y }))
										: undefined
							}
						};
					});
		return layout(shownNodes, edges);
	}, [layout, shownNodes, shownEdges]);

	const selectedNodes = nodes.filter((n) => n.selected);
	const selectedEdges = edges.filter((e) => e.selected);
	const selection: Selection =
		selectedNodes.length + selectedEdges.length !== 1
			? {}
			: {
					node: selectedNodes[0]?.data as DiagramNode | undefined,
					edge: selectedEdges[0]?.data as DiagramEdge | undefined
				};

	// Where the pointer is over the canvas, on screen: a paste lands under it, wherever the
	// view has moved since.
	const pointerAt = useRef<Point | null>(null);
	// Whether the canvas was the last thing clicked or focused: its shortcuts act only then.
	const canvasActive = useRef(false);
	const menuActions = useRef<{
		clipboard: (action: 'copy' | 'cut' | 'paste') => void;
		duplicate: () => void;
	} | null>(null);

	// On a touch screen, a long press opens a menu of what the keyboard does elsewhere:
	// on an element (selected first), or on the background.
	const [menu, setMenu] = useState<(Point & { on: 'node' | 'edge' | 'pane' }) | null>(null);
	const longPress = useRef<LongPress | null>(null);
	// Whether a press began on the menu: the click that ends the long press may land on it.
	const menuPress = useRef(false);
	useEffect(() => {
		const press = new LongPress((at, target) => {
			const flow = flowRef.current;
			const element = target instanceof Element ? target : null;
			if (!flow || element?.closest('input, textarea, button, .react-flow__controls')) return;
			const node = element?.closest('.react-flow__node');
			// A Connection's label and the grips at its ends are part of it, drawn apart.
			const edge = node
				? null
				: element?.closest('.react-flow__edge, .edge-label, .connection-end');
			const id = (node ?? edge)?.getAttribute('data-id');
			if (id) {
				setNodes((current) => current.map((n) => ({ ...n, selected: node ? n.id === id : false })));
				setEdges((current) => current.map((e) => ({ ...e, selected: edge ? e.id === id : false })));
			}
			pointerAt.current = at;
			// Beside the finger (on its left near the right edge), wholly inside the canvas.
			const bounds = flow.getBoundingClientRect();
			const clamp = (value: number, max: number) => Math.max(8, Math.min(value, max - 8));
			const x = at.x - bounds.left;
			const fitsRight = x + 8 + MENU_SIZE.width <= bounds.width - 8;
			menuPress.current = false;
			setMenu({
				x: clamp(fitsRight ? x + 8 : x - 8 - MENU_SIZE.width, bounds.width - MENU_SIZE.width),
				y: clamp(at.y - bounds.top - MENU_SIZE.height / 2, bounds.height - MENU_SIZE.height),
				on: !id ? 'pane' : node ? 'node' : 'edge'
			});
		});
		longPress.current = press;
		return () => press.cancel();
	}, [setNodes, setEdges]);
	useEffect(() => {
		if (!menu) return;
		const close = (e: Event) => {
			if (
				e instanceof KeyboardEvent
					? e.key === 'Escape'
					: !(e.target as Element).closest?.('.context-menu')
			)
				setMenu(null);
		};
		window.addEventListener('pointerdown', close, true);
		window.addEventListener('keydown', close);
		return () => {
			window.removeEventListener('pointerdown', close, true);
			window.removeEventListener('keydown', close);
		};
	}, [menu]);
	const runMenu = (action: MenuAction) => {
		if (!menuPress.current) return;
		setMenu(null);
		if (action === 'properties') return setDrawer('panel');
		if (action === 'delete') return deleteSelected();
		if (action === 'selectAll') {
			setNodes((current) => withSelection(current, true));
			setEdges((current) => withSelection(current, true));
			return;
		}
		if (action === 'duplicate') return menuActions.current?.duplicate();
		menuActions.current?.clipboard(action);
	};
	const deleteSelected = () => {
		project.stopCapturing();
		project.deleteElements(
			diagram.id,
			selectedNodes.map((n) => n.id),
			selectedEdges.map((e) => e.id)
		);
	};
	const [connecting, setConnecting] = useState(false);
	const selectOnly = useCallback(
		(id: string) => {
			setNodes((current) => current.map((n) => ({ ...n, selected: n.id === id })));
			setEdges((current) => current.map((e) => ({ ...e, selected: e.id === id })));
		},
		[setNodes, setEdges]
	);
	/** Links two elements and selects the link, if it has properties to choose; whether it does. */
	const link = (source: string, target: string): boolean => {
		project.stopCapturing();
		const made = kind.connect(project, diagram.id, source, target);
		if (made) selectOnly(made);
		const name = (id: string) => String(nodes.find((n) => n.id === id)?.ariaLabel ?? '');
		announce(strings.canvas.connected(name(source), name(target)));
		return Boolean(made);
	};

	// From an element to its properties and back, without the pointer.
	const panelRef = useRef<HTMLElement>(null);
	const selectedIds = [...selectedNodes, ...selectedEdges].map((element) => element.id);
	/** The element whose Enter went to the properties: with several selected, the one to go back to. */
	const cameFrom = useRef<string | null>(null);
	const goToPanel = () => {
		if (smallScreen) {
			setDrawer('panel');
			// Already open (after "Connect"), it lost the focus with the button; no field takes it,
			// which would bring the keyboard up on a phone.
			requestAnimationFrame(() => {
				if (document.activeElement === document.body)
					panelRef.current?.closest<HTMLElement>('.drawer')?.focus({ preventScroll: true });
			});
			return;
		}
		setSides((open) => ({ ...open, panel: true }));
		requestAnimationFrame(() => {
			const field = panelRef.current?.querySelector<HTMLElement>(FIELDS);
			(field ?? panelRef.current)?.focus();
		});
	};
	/**
	 * Enter saves a field by leaving it, and a new value, an undo's too, draws it afresh: the
	 * focus stays there.
	 */
	const keepField = (e: ReactKeyboardEvent) => {
		const isEnter = e.key === 'Enter' && e.target instanceof HTMLInputElement;
		if (!isEnter && !isUndoKey(e)) return;
		const fields = () => [...(panelRef.current?.querySelectorAll<HTMLElement>(FIELDS) ?? [])];
		const at = fields().indexOf(e.target as HTMLElement);
		requestAnimationFrame(() => {
			if (document.activeElement === document.body) fields()[at]?.focus();
		});
	};
	const onPanelKey = (e: ReactKeyboardEvent) => {
		keepField(e);
		const from = cameFrom.current;
		const id = from && selectedIds.includes(from) ? from : selectedIds[0];
		if (e.key !== 'Escape' || e.defaultPrevented || !id) return;
		// A search field is cleared first.
		if (e.target instanceof HTMLInputElement && e.target.type === 'search' && e.target.value)
			return;
		// Kept from the canvas, which would leave the element.
		e.stopPropagation();
		focusElement(flowRef.current, id);
	};
	const arrows = useRef(new ArrowRun());
	const isArrowMove = useRef(false);
	useEffect(
		() =>
			project.subscribeLocalEdits(() => {
				if (!isArrowMove.current) arrows.current.end();
			}),
		[project]
	);
	/** Moves the selection, a Zone with what it holds; saved at once. */
	const moveSelected = (dx: number, dy: number, at: number) => {
		const all = project.nodes(diagram.id);
		// Some are placed by the drawing, not by hand: a binary Association in UML.
		const fixed = new Set(drawn.nodes.filter((n) => n.draggable === false).map((n) => n.id));
		const chosen = selectedNodes.filter((n) => !fixed.has(n.id));
		if (chosen.length === 0) return;
		const { moving, isNew } = arrows.current.press(at, selectionKey, () => {
			const ids = new Set(chosen.map((n) => n.id));
			const parents = zoneParents(all, estimatedSize);
			for (const node of chosen) {
				if (node.type === 'zone') for (const id of zoneContent(parents, node.id)) ids.add(id);
			}
			return ids;
		});
		if (isNew) project.stopCapturing();
		const moves = all
			.filter((n) => moving.has(n.id))
			.map((n) => ({ id: n.id, x: n.x + dx, y: n.y + dy }));
		isArrowMove.current = true;
		project.moveNodes(diagram.id, moves);
		isArrowMove.current = false;
		const first = moves.find((move) => move.id === chosen[0].id);
		if (!first) return;
		announce(strings.canvas.movedTo(first.x, first.y));
		const { width = 0, height = 0 } = chosen[0].measured ?? {};
		// At once: held, the key would restart an animation at each repeat.
		showBox({ x: first.x, y: first.y, width, height }, 0);
	};
	/** Enter and the arrows on a selected element, before React Flow, which would move it on screen only. */
	const onElementKey = (e: ReactKeyboardEvent) => {
		const element = e.target as Element;
		// The rectangle around a box selection has the focus for all it holds.
		const isGroup = element.matches('.react-flow__nodesselection-rect');
		if (!isGroup && !element.matches('.react-flow__node, .react-flow__edge')) {
			// A button in a node or in its toolbar: React Flow would take the key for the node.
			if (e.key in ARROWS && !isTypingTarget(element)) e.stopPropagation();
			return;
		}
		if (e.metaKey || e.ctrlKey || e.altKey) {
			// The browser's or the system's shortcut: React Flow would move the nodes on this
			// screen only, without a word to the Project.
			if (e.key in ARROWS) e.stopPropagation();
			return;
		}
		const id = element.getAttribute('data-id');
		if (!isGroup && !selectedIds.includes(id ?? '')) return;
		const [dx, dy] = ARROWS[e.key] ?? [0, 0];
		if (e.key === 'Enter' && !e.repeat) {
			cameFrom.current = id;
			goToPanel();
		} else if ((dx || dy) && selectedNodes.length > 0) {
			const step = e.shiftKey ? 20 : 5;
			moveSelected(dx * step, dy * step, e.timeStamp);
		} else return;
		e.preventDefault();
		e.stopPropagation();
	};

	// Keyboard and clipboard, while the canvas was the last thing clicked: Cmd/Ctrl+A selects
	// everything, Escape nothing; copy, cut, paste and Cmd/Ctrl+D duplicate the selection.
	useEffect(() => {
		const onPointer = (e: PointerEvent) => {
			canvasActive.current = Boolean(flowRef.current?.contains(e.target as globalThis.Node));
		};
		// Reached with the keyboard, the canvas is active as if it had been clicked.
		const onFocus = (e: FocusEvent) => {
			canvasActive.current = Boolean(flowRef.current?.contains(e.target as globalThis.Node));
		};
		const copied = () => {
			const ids = getNodes()
				.filter((n) => n.selected)
				.map((n) => n.id);
			return ids.length
				? copyElements(project.nodes(diagram.id), project.edges(diagram.id), ids, diagram.kind)
				: null;
		};
		/** Pastes centred under the pointer when it is over the canvas, else 24px off; selects it. */
		const pasteClip = (clip: Clip, underPointer: boolean) => {
			// Centred on what this Diagram takes of the clip, not on what it leaves out.
			const { nodes } = pasteable(clip, diagram.kind);
			if (nodes.length === 0) return;
			const bounds = clipBounds(nodes);
			const at = underPointer && pointerAt.current ? screenToFlowPosition(pointerAt.current) : null;
			const dx = at ? at.x - (bounds.x + bounds.width / 2) : 24;
			const dy = at ? at.y - (bounds.y + bounds.height / 2) : 24;
			project.stopCapturing();
			const pasted = new Set(project.paste(diagram.id, clip, dx, dy));
			setNodes((current) => current.map((n) => ({ ...n, selected: pasted.has(n.id) })));
			setEdges((current) => current.map((e) => ({ ...e, selected: pasted.has(e.id) })));
			// From an element with the focus to its copy, which the arrows then move.
			if (document.activeElement?.matches('.react-flow__node')) {
				const [first] = pasted;
				focusElement(flowRef.current, first);
			}
		};
		/** Removes what a cut copied: a Zone goes with what it holds. */
		const remove = (clip: Clip) => {
			project.stopCapturing();
			project.deleteElements(
				diagram.id,
				clip.nodes.map((n) => n.id),
				clip.edges.map((e) => e.id)
			);
		};
		// Safari fires no copy or paste event without a text selection or a field: when the
		// event has not come by the next task, the Clipboard API does the work instead.
		let pending: 'copy' | 'cut' | 'paste' | null = null;
		const fallback = (action: 'copy' | 'cut' | 'paste') => {
			pending = action;
			setTimeout(() => {
				if (pending !== action) return;
				pending = null;
				viaClipboardApi(action);
			});
		};
		const viaClipboardApi = (action: 'copy' | 'cut' | 'paste') => {
			// The browser may refuse the Clipboard API out of a user gesture: say so, and lose nothing.
			const clipboard = navigator.clipboard as Clipboard | undefined;
			if (action === 'paste') {
				if (!clipboard) return showNote(strings.clipboard.pasteFailed);
				void clipboard
					.readText()
					.then((text) => {
						const clip = readClip(text);
						if (clip) pasteClip(clip, true);
					})
					.catch(() => showNote(strings.clipboard.pasteFailed));
			} else {
				const clip = copied();
				if (!clip) return;
				if (!clipboard) return showNote(strings.clipboard.copyFailed);
				// A cut removes only once the clipboard holds what it removes.
				void clipboard.writeText(JSON.stringify(clip)).then(
					() => action === 'cut' && remove(clip),
					() => showNote(strings.clipboard.copyFailed)
				);
			}
		};
		// The long-press menu: called from its tap, the Clipboard API is allowed.
		menuActions.current = {
			clipboard: viaClipboardApi,
			duplicate: () => {
				const clip = copied();
				if (clip) pasteClip(clip, false);
			}
		};
		const onKey = (e: KeyboardEvent) => {
			// Already used: the Escape that closed a drawer gave the focus back to the canvas.
			if (e.defaultPrevented) return;
			const shortcut = selectionShortcut(e, canvasActive.current);
			if (!shortcut) return;
			if (shortcut === 'copy' || shortcut === 'cut' || shortcut === 'paste') {
				// The browser's own event comes first where it fires (Chrome, Firefox).
				fallback(shortcut);
				return;
			}
			// Escape keeps its default: a menu or a dialog may want it too.
			if (shortcut !== 'none') e.preventDefault();
			if (shortcut === 'duplicate') {
				// Holding the keys makes one copy, not one per key repeat.
				if (e.repeat) return;
				const clip = copied();
				if (clip) pasteClip(clip, false);
				return;
			}
			setNodes((current) => withSelection(current, shortcut === 'all'));
			setEdges((current) => withSelection(current, shortcut === 'all'));
		};
		const onCopy = (e: ClipboardEvent) => {
			if (!isCanvasClipboard(e, canvasActive.current)) return;
			pending = null;
			const clip = copied();
			if (!clip || !e.clipboardData) return;
			e.preventDefault();
			e.clipboardData.setData('text/plain', JSON.stringify(clip));
			if (e.type === 'cut') remove(clip);
		};
		const onPaste = (e: ClipboardEvent) => {
			if (!isCanvasClipboard(e, canvasActive.current)) return;
			pending = null;
			const clip = readClip(e.clipboardData?.getData('text/plain') ?? '');
			if (!clip) return;
			e.preventDefault();
			pasteClip(clip, true);
		};
		window.addEventListener('pointerdown', onPointer, true);
		window.addEventListener('focusin', onFocus);
		window.addEventListener('keydown', onKey);
		document.addEventListener('copy', onCopy);
		document.addEventListener('cut', onCopy);
		document.addEventListener('paste', onPaste);
		return () => {
			window.removeEventListener('pointerdown', onPointer, true);
			window.removeEventListener('focusin', onFocus);
			window.removeEventListener('keydown', onKey);
			document.removeEventListener('copy', onCopy);
			document.removeEventListener('cut', onCopy);
			document.removeEventListener('paste', onPaste);
		};
	}, [getNodes, project, diagram.id, diagram.kind, screenToFlowPosition, showNote]);

	/** Whether an item is placed without snapping: with Alt, or an Area. */
	const isFree = (item: string, event: { altKey: boolean }) => event.altKey || item === AREA_ITEM;
	// A palette item dragged over the canvas: drawn where it will land, centred on the pointer, snapped.
	const [preview, setPreview] = useState<(Box & { label: string }) | null>(null);
	const previewAt = (event: DragEvent, item = draggedPaletteItem()) => {
		if (!item || !event.dataTransfer.types.includes(PALETTE_MIME)) return null;
		const { label, ...size } = kind.dropPreview(item);
		const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
		return { ...snapping.placeCentred(at, size, isFree(item, event)), label };
	};
	const clearPreview = () => {
		setPreview(null);
		snapping.clearGuides();
	};
	const onDragOver = (event: DragEvent) => {
		event.preventDefault();
		const box = previewAt(event);
		setPreview((current) =>
			current && box && current.x === box.x && current.y === box.y ? current : box
		);
	};
	const onDragLeave = (event: DragEvent) => {
		// Leaving for a child of the canvas is still being over it; by the pointer, since
		// Safari gives no relatedTarget for drags.
		const bounds = flowRef.current?.getBoundingClientRect();
		const inside =
			bounds &&
			event.clientX > bounds.left &&
			event.clientX < bounds.right &&
			event.clientY > bounds.top &&
			event.clientY < bounds.bottom;
		if (!inside) clearPreview();
	};
	const onDrop = (event: DragEvent) => {
		const item = event.dataTransfer.getData(PALETTE_MIME);
		if (!item) return;
		event.preventDefault();
		// The item the drag carries: a drag from another window has no palette item here.
		const box = previewAt(event, item);
		clearPreview();
		endPaletteDrag();
		if (box) place(item, box, isFree(item, event));
	};
	// The last press on the canvas, and whether it became a drag.
	const pressedAt = useRef<Point>({ x: 0, y: 0 });
	const dragged = useRef(false);
	// The armed palette item, placed where the canvas is clicked, whatever is there: the
	// background, a node (into a Zone), a link or its label.
	const placeArmed = (event: ReactMouseEvent) => {
		// The click a long press ends with is not a tap.
		if (longPress.current?.fired) return;
		const current = armedPaletteItem();
		if (current?.diagramId !== diagram.id) return;
		// A key pressed on a button of the canvas, or the end of a drag: not a click to place at.
		if (event.detail === 0 || dragged.current) return;
		// The controls, menus and messages over the canvas keep their clicks.
		if ((event.target as Element).closest(OVER_CANVAS)) return;
		event.stopPropagation();
		const { item } = current;
		armPaletteItem(null);
		const { width, height } = kind.dropPreview(item);
		const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
		const box = snapping.placeCentred(at, { width, height }, isFree(item, event));
		snapping.clearGuides();
		place(item, box, isFree(item, event));
	};
	const place = (item: string, box: Box, free: boolean, focus = false) => {
		project.stopCapturing();
		framed.current = true;
		const id = kind.drop(project, diagram.id, item, box.x, box.y);
		if (id) dropped.current = { id, centre: centreOf(box), free, focus };
		if (id && focus) announce(strings.canvas.added(kind.dropPreview(item).label));
	};
	/** Adds a palette item in the middle of the view, clear of the boxes there, and focuses it. */
	const placeInView = (item: string) => {
		const bounds = flowRef.current?.getBoundingClientRect();
		if (!bounds) return;
		setDrawer(null);
		const middle = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
		const { width, height } = kind.dropPreview(item);
		// Over a Zone or an Area is in it; a new one is put beside everything.
		const isFrame = item === AREA_ITEM || item === 'zone';
		// As drawn: UML places some elements itself, and hides others.
		const taken = drawn.nodes
			.filter((n) => !n.hidden && (isFrame || (n.type !== 'zone' && n.type !== 'area')))
			.map((n) => ({
				...n.position,
				width: n.measured?.width ?? n.width ?? 0,
				height: n.measured?.height ?? n.height ?? 0
			}));
		place(item, freePlace(screenToFlowPosition(middle), { width, height }, taken), true, true);
	};
	// The preview has the model's estimated size: once the canvas has measured the new
	// element, it is centred where the preview was (snapped again at its real size),
	// in the same undo step.
	const dropped = useRef<{ id: string; centre: Point; free: boolean; focus: boolean } | null>(null);
	const { placeCentred, clearGuides } = snapping;
	/** Brings a box to the middle of the view if a part of it is out of sight and all of it fits. */
	const showBox = useCallback(
		(box: Box, duration = prefersReducedMotion() ? 0 : 200) => {
			const view = flowRef.current?.getBoundingClientRect();
			if (!view) return;
			const from = screenToFlowPosition({ x: view.left, y: view.top });
			const to = screenToFlowPosition({ x: view.right, y: view.bottom });
			const inside =
				box.x >= from.x &&
				box.y >= from.y &&
				box.x + box.width <= to.x &&
				box.y + box.height <= to.y;
			const fits = box.width <= to.x - from.x && box.height <= to.y - from.y;
			if (inside || !fits) return;
			const { x, y } = centreOf(box);
			void setCenter(x, y, { zoom: getZoom(), duration });
		},
		[screenToFlowPosition, setCenter, getZoom]
	);
	useEffect(() => {
		const pending = dropped.current;
		const node = pending && nodes.find((n) => n.id === pending.id);
		const size = node?.measured;
		if (!pending || !node || !size?.width || !size.height) return;
		dropped.current = null;
		const box = placeCentred(pending.centre, size as Size, pending.free, pending.id);
		clearGuides();
		if (box.x !== node.position.x || box.y !== node.position.y) {
			project.moveNode(diagram.id, pending.id, box.x, box.y);
		}
		if (!pending.focus) return;
		// Not cancelled by the next change of the nodes, which measuring this one brings.
		requestAnimationFrame(() => {
			selectOnly(pending.id);
			focusElement(flowRef.current, pending.id);
			showBox(box);
		});
	}, [showBox, selectOnly, nodes, placeCentred, clearGuides, project, diagram.id]);
	useEffect(() => {
		if (framed.current || nodes.length === 0) return;
		framed.current = true;
		if (!dropped.current) setFitPending(true);
	}, [nodes]);

	// What the panel edits can be linked from it, as a drag from its dots does.
	const linked = selection.node;
	const choices = linked
		? nodes
				.filter((n) => n.id !== linked.id && kind.canConnect(linked.type, n.type ?? ''))
				.map((n) => ({ id: n.id, label: String(n.ariaLabel) }))
				.sort((a, b) => a.label.localeCompare(b.label))
		: [];
	const palette = (
		<PlaceContext value={placeInView}>
			<kind.Palette />
		</PlaceContext>
	);
	const panel =
		// A Note is the same in every kind of Diagram.
		selection.node?.type === 'note' ? (
			<NotePanel key={selection.node.id} note={selection.node as NoteNode} />
		) : (
			<>
				<kind.Panel selection={selection} />
				{linked && (
					<ConnectField
						key={linked.id}
						choices={choices}
						onConnect={(id) => {
							// The new Connection's panel takes the place of this one, and of the button.
							if (link(linked.id, id)) requestAnimationFrame(goToPanel);
						}}
					/>
				)}
			</>
		);
	const selected = selectedNodes.length + selectedEdges.length > 0;

	return (
		<div className={`workspace ${!smallScreen && sides.panel ? 'workspace-panel' : ''}`}>
			{!smallScreen && (
				<div className={`side side-left ${sides.palette ? '' : 'side-closed'}`}>
					<div className="side-bar">
						<SideToggle side="palette" open={sides.palette} onToggle={toggleSide} />
					</div>
					{sides.palette && palette}
				</div>
			)}
			<div className="flow-column">
				<span className="visually-hidden" role="status">
					<span key={announcement.turn}>{announcement.text}</span>
				</span>
				<div
					ref={flowRef}
					// Focused by the page's skip button.
					tabIndex={-1}
					className={`flow ${connecting ? 'flow-connecting' : ''} ${armed ? 'flow-armed' : ''}`}
					onDrop={onDrop}
					onDragOver={onDragOver}
					onDragLeave={onDragLeave}
					onPointerMove={(e) => {
						const { x, y } = screenToFlowPosition({ x: e.clientX, y: e.clientY });
						pointerAt.current = { x: e.clientX, y: e.clientY };
						cursor.move(x, y);
					}}
					onPointerLeave={() => {
						pointerAt.current = null;
						cursor.leave();
					}}
					onKeyDownCapture={onElementKey}
					onClickCapture={placeArmed}
					onPointerDownCapture={(e) => {
						pressedAt.current = { x: e.clientX, y: e.clientY };
						longPress.current?.pointerDown(e);
					}}
					onPointerMoveCapture={(e) => longPress.current?.pointerMove(e)}
					onPointerUpCapture={(e) => {
						const { x, y } = pressedAt.current;
						// A finger's drag makes no click, and its taps are never quite still.
						dragged.current =
							e.pointerType !== 'touch' &&
							Math.hypot(e.clientX - x, e.clientY - y) > CLICK_DISTANCE;
						longPress.current?.pointerUp();
					}}
					onPointerCancelCapture={() => longPress.current?.pointerUp()}
					// Our long-press menu replaces the browser's for a finger; a mouse keeps its own.
					onContextMenu={(e) => {
						const type = (e.nativeEvent as Partial<PointerEvent>).pointerType;
						if (type ? type !== 'mouse' : coarsePointer) e.preventDefault();
					}}
				>
					{!smallScreen && (
						<button className="skip-button" onClick={goToPanel}>
							{strings.canvas.skipToProperties}
						</button>
					)}
					<ReactFlow
						nodes={drawn.nodes}
						edges={drawn.edges}
						nodeTypes={kind.nodeTypes}
						edgeTypes={kind.edgeTypes}
						onNodesChange={onNodesChange}
						onEdgesChange={onEdgesChange}
						onNodeDragStart={(_event, _node, dragged) => onNodeDragStart(dragged)}
						onNodeDrag={(_event, _node, dragged) => onNodeDrag(dragged)}
						onNodeDragStop={(_event, _node, dragged) => onNodeDragStop(dragged)}
						// Dragging a box-selected group by its selection rectangle: the same gestures.
						onSelectionDragStart={(_event, dragged) => onNodeDragStart(dragged)}
						onSelectionDrag={(_event, dragged) => onNodeDrag(dragged)}
						onSelectionDragStop={(_event, dragged) => onNodeDragStop(dragged)}

						onNodeDoubleClick={(event, node) => {
							// A double tap opens the panel, except where it edits text in place.
							const target = event.target as Element;
							if (smallScreen && node.type !== 'note' && !target.closest('[data-editable]'))
								setDrawer('panel');
						}}
						onConnectStart={() => setConnecting(true)}
						onConnectEnd={() => setConnecting(false)}
						connectionRadius={coarsePointer ? 44 : 20}
						onConnect={({ source, target }) => link(source, target)}
						onDelete={({ nodes: deletedNodes, edges: deletedEdges }) => {
							project.stopCapturing();
							project.deleteElements(
								diagram.id,
								deletedNodes.map((n) => n.id),
								deletedEdges.map((e) => e.id)
							);
						}}
						connectionMode={ConnectionMode.Loose}
						// Selection as in design tools: dragging on the background draws a selection
						// rectangle, Shift+click (or Cmd+click, Ctrl+click off a Mac) adds to it, Delete
						// or Backspace removes it. The view pans with two fingers, the middle or right
						// button, or Space+drag (React Flow's pan key).
						// On a touch screen one finger still pans: there is no Space key to hold.
						selectionOnDrag={!coarsePointer}
						panOnDrag={coarsePointer ? true : [1, 2]}
						multiSelectionKeyCode={MULTI_SELECTION_KEYS}
						deleteKeyCode={['Backspace', 'Delete']}
						// Trackpad gestures, as in Figma: two fingers pan, a pinch zooms (it arrives as a
						// ctrl+wheel), and a mouse wheel zooms with Cmd (Ctrl elsewhere) held, React Flow's
						// default zoom key.
						panOnScroll
						panOnScrollMode={PanOnScrollMode.Free}
						zoomOnPinch
						fitView={frameOnOpen}
						fitViewOptions={{ maxZoom: 1 }}
						// As the rest of the app, whatever the system's color mode.
						forceColorMode="light"
						// A selected edge stays under the boxes.
						elevateEdgesOnSelect={false}
						proOptions={{ hideAttribution: true }}
						ariaLabelConfig={ELEMENT_KEYS}
					>
						<Background gap={16} />
						<ZoomVariable />
						<ViewportPortal>
							{preview && (
								<div
									className="drop-preview"
									style={{
										transform: `translate(${preview.x}px, ${preview.y}px)`,
										width: preview.width,
										height: preview.height
									}}
								>
									{preview.label}
								</div>
							)}
							{snapping.guides.length > 0 && (
								<svg className="snap-guides" width="1" height="1" aria-hidden="true">
									{snapping.guides.map((g, i) => (
										<line
											key={i}
											x1={g.axis === 'x' ? g.at : g.from}
											x2={g.axis === 'x' ? g.at : g.to}
											y1={g.axis === 'x' ? g.from : g.at}
											y2={g.axis === 'x' ? g.to : g.at}
										/>
									))}
								</svg>
							)}
						</ViewportPortal>
						<RemoteCursors diagramId={diagram.id} />
						<Controls showInteractive={false} position={smallScreen ? 'top-right' : 'bottom-left'}>
							<ControlButton
								onClick={() => void tidyUp()}
								title={strings.canvas.tidyUp}
								aria-label={strings.canvas.tidyUp}
							>
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
									<rect x="3" y="4" width="6" height="5" rx="1" />
									<rect x="15" y="4" width="6" height="5" rx="1" />
									<rect x="15" y="15" width="6" height="5" rx="1" />
									<path d="M9 6.5h6M18 9v6" />
								</svg>
							</ControlButton>
						</Controls>
					</ReactFlow>
					{menu && (
						<div
							className="context-menu"
							style={{ left: menu.x, top: menu.y }}
							onPointerDown={() => (menuPress.current = true)}
						>
							{menuActionsOn(menu.on, smallScreen).map((action) => (
								<button key={action} onClick={() => runMenu(action)}>
									{strings.menu[action]}
								</button>
							))}
						</div>
					)}
					{armed && (
						<p className="canvas-note armed-note" role="status">
							{(coarsePointer ? strings.canvas.tapToPlace : strings.canvas.clickToPlace)(
								kind.dropPreview(armed).label
							)}
							<button onClick={() => armPaletteItem(null)}>{strings.canvas.cancel}</button>
						</p>
					)}
					{note && (
						<p className="canvas-note" role="status">
							{note}
						</p>
					)}
				</div>
				{kind.Footer && !smallScreen && <kind.Footer diagram={diagram} />}
			</div>
			{smallScreen ? (
				<div className="dock">
					<div className="dock-buttons">
						<button
							className="dock-button option"
							aria-label={strings.drawer.palette}
							aria-expanded={drawer === 'palette'}
							onClick={() => (armed ? armPaletteItem(null) : toggleDrawer('palette'))}
						>
							<Icon name="add" size={24} />
						</button>
						<span className="dock-spacer" />
						{kind.Footer && (
							<button
								className="dock-button dock-button-text option"
								aria-expanded={drawer === 'footer'}
								onClick={() => toggleDrawer('footer')}
							>
								{kind.footerLabel}
							</button>
						)}
						<button
							className="dock-button option"
							aria-label={strings.drawer.panel}
							aria-expanded={drawer === 'panel'}
							onClick={() => toggleDrawer('panel')}
						>
							<Icon name="properties" size={24} />
							{selected && <span className="dock-dot" aria-hidden="true" />}
						</button>
					</div>
					{drawer === 'palette' && (
						<Drawer title={strings.drawer.palette} onClose={() => setDrawer(null)}>
							{palette}
						</Drawer>
					)}
					{drawer === 'panel' && (
						<Drawer title={strings.drawer.panel} onClose={() => setDrawer(null)}>
							<aside className="panel" ref={panelRef} onKeyDown={keepField}>
								{panel}
							</aside>
						</Drawer>
					)}
					{drawer === 'footer' && kind.Footer && (
						<Drawer title={kind.footerLabel ?? ''} tall onClose={() => setDrawer(null)}>
							<kind.Footer diagram={diagram} embedded />
						</Drawer>
					)}
				</div>
			) : (
				<div className={`side side-right ${sides.panel ? '' : 'side-closed'}`}>
					<div className="side-bar">
						<SideToggle side="panel" open={sides.panel} onToggle={toggleSide} selected={selected} />
					</div>
					{sides.panel && (
						<aside
							className="panel"
							ref={panelRef}
							tabIndex={-1}
							aria-label={strings.drawer.panel}
							onKeyDown={onPanelKey}
						>
							{panel}
						</aside>
					)}
				</div>
			)}
		</div>
	);
}

type SideToggleProps = {
	side: Side;
	open: boolean;
	onToggle: (side: Side) => void;
	/** Something is selected while the properties are folded: said, and dotted. */
	selected?: boolean;
};

/**
 * Folds a side panel into its rail, or unfolds it; the arrow points the way it
 * goes. One button in both states, so that it keeps the keyboard focus.
 */
function SideToggle({ side, open, onToggle, selected }: SideToggleProps) {
	const hidden = !open && selected;
	const label =
		strings.canvas.sides[side][open ? 'hide' : 'show'] +
		(hidden ? ` (${strings.canvas.somethingSelected})` : '');
	const towardsLeft = (side === 'palette') === open;
	return (
		<button
			className="side-toggle"
			title={`${label} — ${strings.canvas.sidesShortcut}`}
			aria-label={label}
			aria-expanded={open}
			onClick={() => onToggle(side)}
		>
			<Icon name={towardsLeft ? 'left' : 'right'} />
			{hidden && <span className="dock-dot side-dot" aria-hidden="true" />}
		</button>
	);
}

/**
 * Gives the canvas its zoom as `--zoom`, so that thin borders stay one screen
 * pixel wide when zoomed out (a thinner one loses pieces on a non-Retina
 * screen).
 */
function ZoomVariable() {
	const zoom = useViewportStore((s) => s.transform[2]);
	const domNode = useOptionsStore((s) => s.domNode);
	useEffect(() => {
		domNode?.style.setProperty('--zoom', String(zoom));
	}, [domNode, zoom]);
	return null;
}

// On a Mac, Ctrl+click is a right click: it opens the context menu.
const MULTI_SELECTION_KEYS =
	typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.userAgent)
		? ['Shift', 'Meta']
		: ['Shift', 'Control'];

type MenuAction = keyof typeof strings.menu;

const ARROWS: Partial<Record<string, [number, number]>> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1]
};

/** What the properties panel is filled in with. */
const FIELDS = 'input, select, textarea';

/** What React Flow describes its focused elements with. */
const ELEMENT_KEYS = {
	'node.a11yDescription.default': strings.canvas.nodeKeys,
	'node.a11yDescription.keyboardDisabled': strings.canvas.nodeKeys,
	'edge.a11yDescription.default': strings.canvas.edgeKeys
};

/**
 * Gives the focus to a node or a link of the canvas. A new one is hidden, and refuses
 * the focus, until React Flow has measured it: tried again for a few frames.
 */
function focusElement(flow: HTMLElement | null, id: string, frames = 10) {
	const element = [
		...(flow?.querySelectorAll<HTMLElement>('.react-flow__node, .react-flow__edge') ?? [])
	].find((candidate) => candidate.getAttribute('data-id') === id);
	element?.focus({ preventScroll: true });
	if (document.activeElement === element || frames === 0) return;
	requestAnimationFrame(() => focusElement(flow, id, frames - 1));
}

/** How far, in pixels, the pointer may move between a press and its release for a click to place. */
const CLICK_DISTANCE = 5;

/** What is over the canvas, not on it. */
const OVER_CANVAS = '.react-flow__controls, .context-menu, .canvas-note, .skip-button';

/** The long-press menu at its largest (five 44px entries, their gaps and its edges), to keep it inside the canvas. */
const MENU_SIZE = { width: 176, height: 5 * 44 + 4 + 12 };

/** What the long-press menu offers on what was pressed; the panel is a drawer only on a small screen. */
function menuActionsOn(on: 'node' | 'edge' | 'pane', smallScreen: boolean): MenuAction[] {
	if (on === 'pane') return ['paste', 'selectAll'];
	const properties: MenuAction[] = smallScreen ? ['properties'] : [];
	const clipboard: MenuAction[] = on === 'node' ? ['duplicate', 'copy', 'cut'] : [];
	return [...properties, ...clipboard, 'delete'];
}

const centreOf = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
