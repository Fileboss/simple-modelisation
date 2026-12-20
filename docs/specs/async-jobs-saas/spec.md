---
title: async-jobs-saas - asynchronous Connections, Jobs and SaaS Skins
tags: [spec, system-design, mcp]
date: 2026-12-20
status: done
---

# async-jobs-saas

Vocabulary: [GLOSSARY](../../../GLOSSARY.md) (Connection, Flow, Component type, Job, Runtime, Skin, Hosting, Legend). Format: [ADR 0009](../../adr/0009-additive-format-changes-after-v0-1.md).

## Problem Statement

A System design diagram draws a message on a queue like a call that waits for its answer. A nightly batch or a queue worker can only be a Service, as if it answered calls. And the external services nearly every system leans on (Stripe, Auth0, Slack) are all the same generic box.

## Solution

- A Connection can be marked **asynchronous**, whatever its Flow and its label: it is drawn dashed.
- **Job**, a Component type for software that runs on a schedule or on work it is given: a cron, a batch, a queue worker.
- **Skins of external services** on a Service, in a section of their own in the picker.

## Implementation Decisions

### Asynchronous Connections

- `async?: true` on a Connection, absent otherwise; `setConnectionAsync(diagram, connection, on)`. Anything but `true`, from a file or a peer, reads as absent, as does one on a Leg.
- Dashes of 8 px, 5 px apart, in the Connection's own color, on the canvas and in the images. The arrowhead stays solid. A Zone's border has shorter dashes, in a paler grey.
- The Legend has a Connection section, "Asynchronous" beside a short dashed arrow, only when one is drawn. A solid line needs no entry.
- In the panel, a checkbox above the Flow, one undo step.
- A line starts and ends on a whole dash (the path's `pathLength` is fitted to the pattern), so that two asynchronous Connections going each way on one line draw the same dashes. A solid Connection sharing the line, or its last segment, hides them, as it hides a Flow's color.

### Job

- `job` follows `service` in the types. A clock in a turning arrow, in olive green.
- It takes a Runtime, Hosting and Provider. Changing between Service and Job keeps the Runtime; a Skin the other type lacks goes back to Generic, as for any type.
- Without a Skin, a Job keeps its own glyph, color and "Job" under its name, its Runtime as a badge. A Service shows the Runtime's logo instead; a Job that did would look just like a Service.
- Skins: Celery, Sidekiq, BullMQ, Laravel Horizon, Hangfire, Spring Batch, then Temporal, Airflow and Apache Spark.

### SaaS Skins

- On the Service type, under "External services": Stripe, PayPal; Auth0, Okta, Clerk; SendGrid, Mailgun, Resend, Brevo; Twilio, Slack; Sentry, Datadog, Google Analytics; Algolia, Google Maps; OpenAI, Anthropic.
- Logos from Simple Icons, like the others. It no longer has Slack, Twilio, SendGrid and OpenAI, nor BullMQ and Hangfire: those show their initials.
- Choosing one changes the Skin only. A Hosting, External included, stays a choice of its own.

### Choosing among many

- A section of more than 5 choices shows its 5 most common on top, plus the current one; its own "Show All" opens the others under them. One of 5 or fewer shows whole. This holds for Skins, Runtimes and Providers.
- The search field shows as soon as a list has more than 5 choices, without unfolding it, and looks through all its sections. Choosing a result empties it.
- Replaces what [skin-picker](../skin-picker/spec.md) set: 10 Service Skins, 6 Runtimes and 7 Providers shown, a search in the unfolded list only.

### MCP

- `connect_components` and `set_connection` take `async` (a boolean); `get_diagram` gives it on every Connection.
- `add_component` and `set_component` take `type: job`, with a `runtime`; `get_diagram` gives a Job's `runtime`. The descriptions name the new Skins.

### What an older version does

Additive, without migration: existing Projects and files read unchanged. On the new data, v0.6.0:

| Data                       | Shared Project                                                                                                       | File                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| a Job                      | left out with its Connections, counted in the banner, kept in the document; missing from a file or a copy made there | refused ("Malformed element in …")      |
| an asynchronous Connection | drawn solid, kept in the document; lost in a copy made there (paste, duplicate)                                      | accepted, drawn solid, the mark dropped |
| a new Skin                 | shown as Generic, kept in the document until another is chosen; Generic in a copy made there                         | accepted, read as Generic               |

## Testing Decisions

- Model: the mark set, cleared, undone, kept by a file and a paste, read as absent when malformed; a Job's Runtime, kept from and to a Service, with the existing tests of fields and types; a SaaS Skin leaves the Hosting alone.
- SVG: dashes with the arrowhead's marker; the Legend with and without an asynchronous Connection; a Job beside a Service of the same Runtime.
- MCP: create, change and read both, refusals included.
- By hand: palette, panel, picker, undo, a phone, the PNG and SVG exports, the example Project, v0.6.0 on the new data.

## Out of Scope

Other line styles; a Job's schedule as a field (the label or a Note says it); setting External along with a SaaS Skin; Skins of our own.
