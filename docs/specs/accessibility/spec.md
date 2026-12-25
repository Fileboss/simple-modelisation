---
title: accessibility - drawing with the keyboard, readable names and colors
tags: [spec, ui, accessibility]
date: 2026-12-25
status: done
---

# accessibility

Vocabulary: [GLOSSARY](../../../GLOSSARY.md). Source: the UI review against [Vercel's interface guidelines](https://vercel.com/design/guidelines); its first batch is `ui-fixes`.

## Problem Statement

A Diagram can be read with the keyboard but not drawn: the palette and the links are drag only, a move with the arrow keys is lost on reload, and the properties are some 80 Tab presses away from the element they describe. A screen reader hears "Edge from" and two ids, and fields without a name. Brand colors used for text go down to 1.8:1. Fingers get buttons 19px high.

## Solution

Every gesture that draws has a click and a keyboard way. Elements, fields and buttons say what they are. Text keeps a contrast of 4.5:1. Controls are at least 24px with a mouse, 44px high with a finger.

## Acceptance criteria

### Drawing without dragging

1. A palette item takes the focus. Enter or Space adds it at the centre of the view, clear of other boxes, selects it and gives it the focus. A click arms it, as a tap does on a phone, and the next click on the canvas places it; Escape gives up.
2. The panel of a Component, an Entity, an Association or a View has "Connect to": a list of what it can be linked to, and a button. It makes what a drag between the two makes.
3. The arrow keys move the selection, 5px at a time (20 with Shift), a Zone with what it holds, and the move is saved, shared and undone like a drag.
4. Enter on a selected element goes to its properties; Escape in the properties goes back to it.
5. Copy, cut, paste, duplicate and select all work when the keyboard focus is in the canvas, not only after a click.
6. Two buttons, shown when they have the focus, skip to the Diagram and past the canvas to the properties.
7. The Project's name in the header can be changed with the keyboard.
8. After a rename with Enter or Escape, the focus goes back to where it was.

### Names

9. Nodes are named by type and name ("Service: Ticketing API"), links by their two ends ("Connection from Web browser to Stripe, Pays by card").
10. Every field and icon button has a name; those of an Attribute say which one ("Move email up").
11. A failed import and a change of the sync status are announced.
12. The browser tab says the Diagram and the Project.
13. Undo and Redo look and say unavailable when there is nothing to undo or redo.

### Colors and sizes

14. Text drawn in a brand's, a Component type's or a Flow's color is darkened to 4.5:1 on white, on the canvas and in the images alike; logos and borders keep the brand's color. Initials on a Participant's color are dark when white would not show.
15. Buttons are at least 24px each way with a mouse; with a finger, 44px high.

## Implementation Decisions

- The model package gets a small module that darkens a color for text and picks white or dark on a color, used by the canvas and the SVG renderer.
- Arrow keys write to the Project document at once, in place of React Flow's own handling, which moves nodes on screen only. Presses close together are one undo step.
- Each kind of Diagram says what a node can be linked to, beside `connect`, which stays the only place that links.
- Choices that were `radio` buttons without the arrow keys a radio group promises become pressed buttons, as the other choices of the panels already are.

## Testing Decisions

- Unit tests: the color module (every catalog color reaches 4.5:1), the free place for a new element, what a node can be linked to.
- The rest by hand in a browser, keyboard only, not in CI.

## Out of Scope

- Resizing a Zone, an Area or a Note, and moving a Connection's label, with the keyboard: noted in BACKLOG.md.
- A dark theme, and the visual unity of the controls (next batch).
