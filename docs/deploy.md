---
title: Deploy
tags: [deploy, operations]
date: 2026-12-07
---

# Deploy

One Docker image serves the app, the sync of Shared Projects and the MCP endpoint. A `vX.Y.Z` tag publishes it as `ghcr.io/fileboss/simple-modelisation:X.Y.Z`.

| Setting                | Default                          | What it does                                                                                                                                                                                                                  |
| ---------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                 | `3000`                           | The port the app, `/sync` and `/mcp` answer on.                                                                                                                                                                               |
| `STORAGE`              | `sqlite`                         | `sqlite` keeps Shared Projects in `DATA_DIR`; `none` makes the server a relay that stores nothing (below).                                                                                                                    |
| `DATA_DIR`             | `/data`                          | Where the SQLite file lives (`sqlite` storage only): mount a volume there.                                                                                                                                                    |
| `MCP`                  | `on` with storage, `off` without | The MCP endpoint on `/mcp`. It works on stored documents, so `STORAGE=none` with `MCP=on` refuses to start.                                                                                                                   |
| `MAX_DOCUMENTS`        | `500`                            | Shared Projects held in memory at once; past it, a new share is refused and the app says the server is busy.                                                                                                                  |
| `MAX_DOCUMENTS_PER_IP` | `20`                             | Shared Projects one address may have open at once; a team behind one address shares it, so raise it for a private server.                                                                                                     |
| `MAX_STORAGE_MB`       | `1024`                           | The stored Shared Projects' total size (`sqlite` storage); past it, a new share is refused for good. Projects already stored keep working and growing, each up to 5 MB.                                                       |
| `EXPIRY_DAYS`          | unset                            | Deletes a stored Shared Project nobody has opened (a Participant or an agent) for that many days, checked at start and hourly; never when unset. Anyone who still has it in their browser shares it again on their next open. |
| `EXAMPLE_PROJECT`      | `off`                            | `on` gives each browser, once, its own copy of an example Project (a festival's ticketing: a System design diagram and an MCD). It is an ordinary Local Project: changing or deleting it affects nobody else.                 |
| `TRUST_PROXY`          | unset                            | Set to `true` only behind a reverse proxy that sets `X-Forwarded-For`, so the per-address limits see real addresses. Only when the proxy alone can reach the port: a client connecting directly would pick its own address.   |

The image runs as an unprivileged user, carries no package manager, and reports its health to Docker from `GET /health` (`200 ok`), which a proxy or an uptime check can use too.

Two examples:

- `docker-compose.yml`: Shared Projects stored in a volume, MCP on.
- `docker-compose.public.yml`: a public relay, nothing stored, MCP off, the example Project on; read-only, no capabilities, memory and processes bounded; its port is open to the host only, for the reverse proxy in front of it.

With `TRUST_PROXY=true`, nothing but the proxy may reach the server: `docker-compose.public.yml` publishes its port on `127.0.0.1`, for a proxy on the host. A proxy in a container instead shares a network with the app's container alone, and the app publishes no port.

Behind a reverse proxy, pass WebSocket upgrades on `/sync` through, keep the `Host` header (or set `X-Forwarded-Host`), and set `TRUST_PROXY=true`: the server refuses WebSocket upgrades whose `Origin` names another host. Caddy's `reverse_proxy` does all of this by default.

## Relay mode (`STORAGE=none`)

The server keeps nothing on disk. A Shared Project lives in its memory only while at least one Participant has it open, and is forgotten when the last one leaves. Every Participant keeps the Project in their browser; the first one back brings it to the server again, and what each did meanwhile merges.

What people see: a Share link opens only while someone has the Project open; otherwise the page says so. Local Projects are unchanged. Nothing is lost while one Participant still has their copy, but nobody but the Participants holds one: exporting a Project as JSON is the only backup.

Limits that bound a public server: 5 MB per document (a change that would pass it is refused), 64 KB per Presence message, 50 connections and `MAX_DOCUMENTS_PER_IP` open documents per address, 30 new shares per hour per address with storage, `MAX_DOCUMENTS` documents in memory, `MAX_STORAGE_MB` stored. An IPv6 address counts by its /64.

## MCP for agents

With storage on, agents read and edit Shared Projects given their Share link, and draw their Diagrams as SVG (System design, and MCDs in Merise or UML), ready to commit and show in a README, or as PNG, which they can look at themselves. PNGs are drawn with the server's own fonts: Latin, Greek and Cyrillic, no emoji. They get a link to each image, under `/exports/`, that works for 15 minutes; anyone holding it sees the image, and nothing else of the Project. Behind a reverse proxy, `TRUST_PROXY=true` and `X-Forwarded-Proto` make it an `https` one (Caddy sets the header by default).

```sh
claude mcp add --transport http simple-modelisation http://localhost:3000/mcp
```
