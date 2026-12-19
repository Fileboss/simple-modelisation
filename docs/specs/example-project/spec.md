---
title: example-project - An example Project in every browser
tags: [spec, example, deploy]
date: 2026-12-19
status: done
---

# example-project

Vocabulary: [GLOSSARY](../../../GLOSSARY.md) (Example project, Local Project, System design diagram, MCD, View, CIF, Inheritance).

## Problem Statement

Someone who opens a public deployment finds an empty list: nothing shows what a System design diagram or an MCD looks like here, nor how the two describe one system.

## Solution

With `EXAMPLE_PROJECT=on`, each browser receives once its own copy of an Example project, a festival's ticketing, with both kinds of Diagram. It is an ordinary Local Project: changed, shared or deleted like any other, with no effect on anyone else's.

## Implementation Decisions

- `EXAMPLE_PROJECT` is `on` or `off`, off by default, with either storage; `docker-compose.public.yml` turns it on. Anything else refuses to start.
- The server only says whether it is on (`GET /config.json`). The example itself ships with the app, as an ordinary exported Project file, loaded only when needed. To change it: edit it in the app, export it, replace the file.
- The home page adds it, without opening it, also in a browser that already has Projects. Someone who comes by a Share link goes straight to the Shared Project and finds the example on their first visit to the home page.
- Once per browser: it never comes back by itself after being deleted, and two tabs opened together add one. While the list is empty, a button adds it again and opens it.
- Each copy has its own Project id, so sharing one never meets another's. Copies are never updated by a later version.
- If the server cannot be asked, or the copy cannot be stored, the home page works as usual and the next visit tries again.

### The example

"Example: Festival ticketing", in English, the System design diagram first.

- **System design**: festival-goers and organizers on the web, gate staff scanning on Android; a Zone at Scaleway with Traefik, a Next.js shop, one NestJS API, PostgreSQL, Redis (places held while paying), RabbitMQ, a Python worker making the PDF tickets, Object storage; outside, Stripe, paid from the browser and confirming back, and an email service.
- **MCD**: Festival, Stage (relative to its Festival), Time slot and Artist, joined by a ternary Association with a CIF; Ticket type, Order and its Order lines (relative to it, keeping the price when ordered), Payment; a Ticket per place once the Order is paid, scanned at each entry; Account, either Customer or Staff (XT); a View of sales per Ticket type.
- Understandable first: an advanced feature is there only where the domain calls for it.

## Testing Decisions

- Server: the route, on and off.
- App: given once, not after a deletion, not twice by two tabs, again after a failure.
- The shipped file: read without loss, no overlapping boxes, an MLD without warnings.
- By hand, not in CI: the generated script run by PostgreSQL; both Diagrams looked at; first visit, deletion, reload, the button.

## Out of Scope

In the example: refunds, scanning offline, overselling, clashes in the line-up. A real launch needs them; they would bury what the example shows.

An example chosen by the operator, a translated example, Skins for Stripe and email services (in the backlog).
