---
title: diagram-tabs - The Diagrams' tabs redrawn
tags: [spec, ui]
date: 2026-12-19
status: done
---

# diagram-tabs

Vocabulary: [GLOSSARY](../../../GLOSSARY.md) (Diagram, System design diagram, MCD).

## Problem Statement

The tabs are neither clear nor pleasant. The open one hardly stands out; "SD" means nothing to a newcomer and "MCD MCD" says it twice; the two add buttons look like tabs and sit off their line. Worse, the "×" of the open tab reads as _close_ and deletes the Diagram at once.

## Solution

A tinted bar, whose open tab joins the canvas below it, with a line in the color of its kind. A small picture of each kind replaces the badges. The open tab's actions are in a "⋯" menu, where deleting asks first, and one New Diagram button offers both kinds.

## Implementation Decisions

- The pictures take the canvas's own shapes and colors: two Components and their Connection, an Entity and its Association. They are named for screen readers, and the phone's Diagram picker shows them too.
- "⋯" holds Rename, Duplicate and Delete, the same actions as the phone's picker, from one component. Closing the menu forgets a deletion not confirmed. Double-click still renames, dragging and Alt+Shift+arrows still reorder.
- Opening a tab moves none of the others: each keeps the room of its name in bold and of its "⋯".
- New Diagram stays in sight at the end of the bar when the tabs are too many to fit.
- Menus are native popovers: over everything, closed by Escape, a click elsewhere, or the bar scrolling under them.
- Enter and Space open the tab that has the focus, which they did not.

## Testing Decisions

- Where a menu opens, as a function.
- By hand, not in CI: every action in both menus, keyboard included; a cancelled deletion and one undone; tabs too many to fit; reordering; the phone's picker.

## Out of Scope

Tabs in the project's header (one bar less), closing a tab without deleting its Diagram.
