---
title: Compatibility in the model and over MCP
tags: [ticket]
date: 2026-12-21
status: done
blocked_by: []
---

# Compatibility in the model and over MCP

Spec: [runtime-skin-coherence](../spec.md).

## What to build

The table of the Runtimes each Skin runs on, the seven new framework Skins, the Project document clearing the other side, and MCP refusing a pair that does not fit.

## Acceptance criteria

- [x] The table answers the spec's rows, Spark's and Temporal's several Runtimes, and the Skins that take none
- [x] ASP.NET Core, Gin, Echo, Axum, Actix Web, Flask and Symfony are Service Skins with a look (initials for Echo and Axum)
- [x] Setting a Skin or a Runtime clears the other when they do not fit, in one undo step; reading leaves an old pair alone
- [x] `add_component` and `set_component` refuse a pair that does not fit, with the spec's messages; a call that sets neither side goes through
