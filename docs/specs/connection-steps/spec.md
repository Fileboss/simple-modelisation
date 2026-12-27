---
title: connection-steps - Numbered steps on Connections
tags: [spec, system-design, mcp]
date: 2026-12-26
status: done
---

# connection-steps

Vocabulary: [GLOSSARY](../../../GLOSSARY.md) (Connection, Step, Flow). Format: [ADR 0009](../../adr/0009-additive-format-changes-after-v0-1.md).

## Problem Statement

A System design diagram shows who calls whom, not in which order: a reader cannot follow a journey (a purchase, a sign-in) through it.

## Solution

A Connection takes one or more **Steps**, the numbers at which a journey goes through it. They show in a dark segment at the start of its label, on the canvas and in the images. A Diagram has one journey; another one is told on a duplicate of the Diagram.

## Implementation Decisions

- **Model**: an optional field on a Connection, `steps`: whole numbers from 1 to 99, sorted, without repeats, 8 at most. Approved by the user on 2026-12-26. Anything else a file or a peer wrote is left out when read. An earlier version of the app ignores it.
- **Parallel Steps**: two Connections may have the same number.
- **Panel**: a Steps field ("1, 4"), put back as it was when what is typed is not Steps; a button giving the Connection the next number of the Diagram.
- **Inserting**: when another Connection has one of its numbers, a button moves the others: from that number on, theirs go up by one. When the numbers have gaps, a button closes them, keeping order and parallel Steps. Both show, greyed when they do nothing, once the Diagram has Steps. Each is one undo step.
- **Label**: a Connection with Steps and nothing else gets a pill too. Placement, dragging and Tidy up count the segment's width.
- **MCP**: `connect_components` and `set_connection` take `steps` (`[]` clears) and `shift_steps`, which inserts; `get_diagram` gives `steps`.
- Screen readers hear the Steps with the Connection's name.

## Acceptance Criteria

- [x] Steps typed, added with the button, cleared; a wrong text changes nothing.
- [x] Inserting moves the others, and never past 99; closing gaps keeps parallel Steps; both undone at once.
- [x] The canvas, the SVG and the PNG show the same segment, with and without a label or a Flow, on a wrapped label too.
- [x] Steps survive a file, a copy, a duplicated Diagram and a reload.
- [x] An agent sets, inserts, clears and reads them.

## Out of Scope

- Several named journeys on one Diagram, and playing a journey step by step.
- Steps on MCDs.
- Steps pasted in the same Diagram keep their numbers, as the rest of a Connection does.
