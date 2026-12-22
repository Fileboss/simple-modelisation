---
title: Pickers that put what fits first
tags: [ticket]
date: 2026-12-21
status: done
blocked_by: [1]
---

# Pickers that put what fits first

Spec: [runtime-skin-coherence](../spec.md).

## What to build

The Skin and Runtime grids of a Service and a Job order what fits first and grey the rest, with a tooltip; the Runtime section follows the Skin.

## Acceptance criteria

- [x] Short section: fitting first, greyed after; long section folded: five that fit plus the current one; unfolded and searched: fitting first
- [x] A section with nothing that fits says "None runs on <Runtime>"
- [x] A greyed choice is clickable, with "Runs on …: choosing it clears …"
- [x] The Runtime section is hidden for a Skin that takes none, unless a Runtime is still set
