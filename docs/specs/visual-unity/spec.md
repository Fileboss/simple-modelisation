---
title: visual-unity - one look for the controls around the canvas
tags: [spec, ui, design]
date: 2026-12-25
status: done
---

# visual-unity

Vocabulary: [GLOSSARY](../../../GLOSSARY.md). Third and last batch of the UI review, after `ui-fixes` and [accessibility](../accessibility/spec.md).

## Problem Statement

The controls around the canvas were drawn one item at a time, and it shows: 18 text sizes, 11 corner radii and 9 shadows for the same few jobs; five ways to show the option that is chosen; arrows, crosses and gears written as characters, which every system draws its own way. In the MCD palette "Vertical" touches its border, in the System design one "Message queue" takes two lines and the names of Zone and Note are out of line with the others. An Attribute's checkboxes wrap differently from one to the next, and "Auto-increment" is cut. The home page never says the app's name.

## Solution

A few shared values, named once in the style sheet, used by every control. Two looks for what is chosen. Icons drawn by the app. Palettes and properties whose lines are aligned.

## Acceptance criteria

### Shared values

1. Text around the canvas has five sizes, corners three radii, floating things two shadows (one more for the drawer, which rises from the bottom), each a CSS variable. The same for the colors used more than once.
2. Menus (Export, a tab's "⋯", New Diagram, the phone's menus, the long-press menu) are one surface with one kind of row.
3. Buttons, fields and lists side by side have the same height.
4. What the canvas draws is unchanged: its values are those of the exported images.

### What is chosen

5. A switch between ways to see the same thing (Notation, Tidy up direction, MLD or PostgreSQL) is a segmented control: a tinted track, the current one raised on it.
6. A choice that sets a property (Skin, Runtime, Hosting, Provider, Flow, Disk kind...) and an armed palette item have an accent border on a light accent background. A color swatch, which is its own background, has the accent ring only.
7. The look follows `aria-pressed`: what is shown and what is said cannot differ.

### Icons

8. No character stands for an icon in a button: back, menu, undo, redo, unfold, more, add, move up or down, remove, close, help, properties, warning. Names for screen readers are unchanged.

### Palettes, properties, home

9. Every palette item is on one line, with its name at the same distance from the edge; no switch is cut.
10. An Attribute takes the same lines whatever its type: name and buttons, type over the full width, then ID, Optional and Unique on one line, then Check and Comment.
11. The home page shows the app's logo, its name and what it does.
12. No sideways scroll at 390, 768, 1024 and 1440px; targets keep the sizes of the accessibility batch, text its contrast.

## Testing Decisions

- By hand in a browser, with shots before and after at 1440 and 390px, not in CI: these are looks. The checks of the two first batches are run again.

## Out of Scope

- A dark theme.
- The colors and shapes of the elements drawn on the canvas.
