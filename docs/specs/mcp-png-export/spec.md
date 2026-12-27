---
title: mcp-png-export - Agents see the Diagram they drew
tags: [spec, mcp]
date: 2026-12-27
status: done
---

# mcp-png-export

Decision: [ADR 0013](../../adr/0013-resvg-png-on-the-server.md).

## Problem Statement

An agent draws a Diagram without seeing it: `export_diagram` answers SVG, which models read as text, not as an image. Overlaps and detours go unnoticed unless a person looks.

## Solution

`export_diagram` takes `format: "png"`. The image is in the answer, so the agent sees it at once, with a link to a sharper one to pass on. SVG stays the default.

## Implementation Decisions

- The image shown is at most 2,000 pixels on its longest side; the linked one is as sharp as the app's PNG export. Below 70% of its size, the answer says so.
- One Diagram at a time. Without `diagram`, the only one with something in it, else the error names them.
- Links are those of SVG images: 15 minutes, nothing said of the Project, the same bounded memory.
- Images are drawn one after the other; past 8 waiting, a new one is refused. So is a Diagram of more than 50,000 characters or 2 MB of SVG, which would hold up the others for seconds.
- What the fonts lack is found in the fonts themselves, and named in the answer.
- The server's instructions and `layout_diagram` point to it.

## Acceptance Criteria

- [x] An agent asking for PNG receives an image it can see and a working link.
- [x] The image matches the SVG: text, Skins, arrows, dashes, Legend, both Notations.
- [x] A Diagram too large to read, too spread out to draw, or with text the fonts lack is said to be so.
- [x] It works in the Docker image, which has no fonts.
- [x] SVG answers are unchanged.

## Out of Scope

- Part of a Diagram, or a zoom on some elements.
- Fonts for other scripts, and emoji.
