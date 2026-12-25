import {
	useEffect,
	useRef,
	useState,
	type CSSProperties,
	type KeyboardEvent as ReactKeyboardEvent,
	type PointerEvent as ReactPointerEvent,
	type RefObject
} from 'react';
import type { Diagram, DiagramKind, ProjectDocument } from '@simple-modelisation/model/project.ts';
import { EditableText } from '../canvas/EditableText';
import { Icon } from '../ui/Icon';
import { PopoverMenu } from '../ui/PopoverMenu';
import { strings } from '../ui/strings';
import { followDrag } from '../ui/follow-drag';
import { DiagramActions } from './DiagramActions';
import { DiagramKindIcon } from './DiagramKindIcon';
import { dropIndex, shiftOf, withinRow, type TabBox } from './tab-order';

/** How far, in pixels, a press on a tab goes before it drags it rather than opens it. */
const DRAG_START = 5;

type Props = {
	project: ProjectDocument;
	diagrams: Diagram[];
	openId: string | undefined;
	onSelect: (id: string) => void;
	onDuplicate: (id: string) => void;
	onAdd: (kind: DiagramKind) => void;
};

/** The Diagrams' tabs, dragged into another order (Alt+Shift+Left or Right on the keyboard). */
export function DiagramTabs({ project, diagrams, openId, onSelect, onDuplicate, onAdd }: Props) {
	const row = useRef<HTMLDivElement>(null);
	// The open Diagram's tab shows, however many there are.
	useEffect(() => {
		tabsIn(row.current)
			.find((tab) => tab.dataset.tab === openId)
			?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}, [openId]);

	const order = diagrams.map((d) => `${d.id} ${d.name}`).join('\n');
	const { drag, start } = useTabDrag(row, order, (id, index) => project.moveDiagram(id, index));

	const [renaming, setRenaming] = useState<string | null>(null);
	// Deleted by a peer meanwhile: back by an undo, its tab must not take the focus.
	if (renaming !== null && !diagrams.some((d) => d.id === renaming)) setRenaming(null);

	const moveBy = (id: string, step: -1 | 1) => {
		const at = diagrams.findIndex((d) => d.id === id);
		project.moveDiagram(id, at + step);
		// Moved in the page, the tab may lose the focus.
		requestAnimationFrame(() =>
			tabsIn(row.current)
				.find((tab) => tab.dataset.tab === id)
				?.querySelector<HTMLElement>('.tab-name')
				?.focus()
		);
	};

	const style = (id: string): CSSProperties | undefined => {
		if (!drag) return undefined;
		const x = id === drag.id ? drag.dx : shiftOf(drag.boxes, drag.id, drag.index, id);
		return { transform: `translateX(${x}px)` };
	};
	return (
		<nav className="tab-bar">
			<div className={`tabs ${drag ? 'tabs-dragging' : ''}`} ref={row}>
				{diagrams.map((d) => (
					<div
						key={d.id}
						data-tab={d.id}
						className={`tab tab-${d.kind} ${d.id === openId ? 'tab-open' : ''} ${d.id === drag?.id ? 'tab-dragged' : ''}`}
						style={style(d.id)}
						onPointerDown={(e) => start(e, d.id)}
					>
						<div
							className="tab-name"
							role="button"
							tabIndex={0}
							aria-current={d.id === openId || undefined}
							title={strings.project.moveTabHint}
							onClick={() => onSelect(d.id)}
							onKeyDown={(e: ReactKeyboardEvent) => {
								// A press on the tab itself, not one in the field renaming it.
								if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
									e.preventDefault();
									onSelect(d.id);
								}
								if (!e.altKey || !e.shiftKey) return;
								const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : null;
								if (step === null) return;
								e.preventDefault();
								moveBy(d.id, step);
							}}
						>
							<DiagramKindIcon kind={d.kind} />
							<span className="tab-label" data-name={d.name}>
								<EditableText
									name="diagram-name"
									value={d.name}
									onChange={(name) => project.renameDiagram(d.id, name)}
									isEditing={renaming === d.id}
									onEditingChange={(editing) => setRenaming(editing ? d.id : null)}
								/>
							</span>
						</div>
						{d.id === openId && (
							<PopoverMenu
								className="tab-more"
								label={strings.project.diagramActions(d.name)}
								trigger={<Icon name="more" />}
							>
								<DiagramActions
									name={d.name}
									onRename={() => setRenaming(d.id)}
									onDuplicate={() => onDuplicate(d.id)}
									onDelete={() => project.deleteDiagram(d.id)}
								/>
							</PopoverMenu>
						)}
					</div>
				))}
			</div>
			<PopoverMenu
				className="tabs-add"
				trigger={
					<>
						<Icon name="add" />
						{strings.project.newDiagram}
					</>
				}
			>
				<button onClick={() => onAdd('system')}>
					<DiagramKindIcon kind="system" decorative />
					{strings.project.addSystem}
				</button>
				<button onClick={() => onAdd('mcd')}>
					<DiagramKindIcon kind="mcd" decorative />
					{strings.project.addMcd}
				</button>
			</PopoverMenu>
		</nav>
	);
}

type Drag = { id: string; dx: number; index: number; boxes: TabBox[] };

/** How long a finger rests on a tab to drag it; moving before that scrolls the row. */
const LONG_PRESS = 300;
/** How near an end of the row a drag scrolls it, and how fast, in pixels (per frame). */
const SCROLL_EDGE = 40;
const SCROLL_STEP = 10;

const tabsIn = (nav: HTMLElement | null) => [
	...(nav?.querySelectorAll<HTMLElement>('[data-tab]') ?? [])
];

/**
 * Dragging a tab along its row, with a mouse, a pen, or a finger after a long
 * press: followed on the window, so that it goes on outside the row. Escape,
 * losing the pointer or a change of the tabs (`order`, by a peer or an agent)
 * leaves them as they are.
 */
function useTabDrag(
	nav: RefObject<HTMLElement | null>,
	order: string,
	onDrop: (id: string, index: number) => void
) {
	const [drag, setDrag] = useState<Drag | null>(null);
	const cancel = useRef<(() => void) | null>(null);
	useEffect(() => () => cancel.current?.(), [order]);

	const start = (event: ReactPointerEvent, id: string) => {
		const target = event.target as Element;
		// Ctrl+click is a right click on a Mac.
		if (event.button !== 0 || event.ctrlKey || !event.isPrimary) return;
		if (target.closest('input, button, [popover]')) return;
		cancel.current?.();

		const row = nav.current;
		const startX = event.clientX;
		const startScroll = row?.scrollLeft ?? 0;
		let x = startX;
		let current: Drag | null = null;
		let frame = 0;

		const follow = () => {
			if (!current) return;
			const { boxes } = current;
			const dx = withinRow(boxes, id, x - startX + (row?.scrollLeft ?? 0) - startScroll);
			current = { id, dx, index: dropIndex(boxes, id, dx), boxes };
			setDrag(current);
		};
		/** Near an end of the row, scrolls it: the tabs out of sight can be reached. */
		const scroll = () => {
			const bounds = row?.getBoundingClientRect();
			if (row && bounds) {
				const by =
					x > bounds.right - SCROLL_EDGE
						? SCROLL_STEP
						: x < bounds.left + SCROLL_EDGE
							? -SCROLL_STEP
							: 0;
				const before = row.scrollLeft;
				if (by) row.scrollLeft += by;
				if (row.scrollLeft !== before) follow();
			}
			frame = requestAnimationFrame(scroll);
		};
		cancel.current = followDrag(event, {
			distance: DRAG_START,
			pressDelay: event.pointerType === 'touch' ? LONG_PRESS : undefined,
			onBegin: () => {
				const boxes = tabsIn(row).map((tab) => {
					const { left, width } = tab.getBoundingClientRect();
					return { id: tab.dataset.tab!, left, width };
				});
				current = { id, dx: 0, index: boxes.findIndex((b) => b.id === id), boxes };
				frame = requestAnimationFrame(scroll);
			},
			onMove: ({ clientX }) => {
				x = clientX;
				follow();
			},
			onDrop: () => {
				if (!current) return;
				const { index, boxes } = current;
				if (index !== boxes.findIndex((b) => b.id === id)) onDrop(id, index);
			},
			onEnd: () => {
				cancel.current = null;
				cancelAnimationFrame(frame);
				setDrag(null);
			}
		});
	};
	return { drag, start };
}
