---
title: Views and read links in the Project document
tags: [ticket]
date: 2026-12-10
status: done
blocked_by: []
---

# Views and read links in the Project document

Spec: [mcd-views](../spec.md).

## What to build

The `view` node and the `reads` edge on MCDs, the query scan (ADR 0012) and the column scan, their operations in the Project document, their reading from a file or a peer, copy and paste.

## Acceptance criteria

- [x] Add, change, refuse (with reasons), bounds, refused on a System design diagram
- [x] Read links: one per pair, never to itself, only to an Entity, an Association or a View; removed with their target; dropped on paste without their target
- [x] Bad values from a file or a peer left out
- [x] Column scan cases (aliases, qualified names, `*`, expressions, `WITH`, nested `SELECT`s, strings with commas)
