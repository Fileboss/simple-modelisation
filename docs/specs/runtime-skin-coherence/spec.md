---
title: runtime-skin-coherence - Skins and Runtimes that go together
tags: [spec, system-design, mcp]
date: 2026-12-21
status: done
---

# runtime-skin-coherence

Vocabulary: [GLOSSARY](../../../GLOSSARY.md) (Component type, Service, Job, Skin, Runtime). Format: [ADR 0009](../../adr/0009-additive-format-changes-after-v0-1.md); nothing is added to it.

## Problem Statement

A Service's or a Job's Skin and its Runtime are picked apart, from full lists. With Java as the Runtime, the Skin picker still offers Next.js, Django and Laravel first; with NestJS as the Skin, the Runtime picker offers Python and Go. Nothing stops a NestJS on Java, and a reader of the diagram is left wondering.

## Solution

Each framework, product or job library that has a language says which Runtimes it runs on. Once one side is chosen, the other picker puts what fits first and greys what does not, at the end of the list. A greyed choice can still be made: it then clears the other side, in one undo step. Agents over MCP are refused a pair that does not fit.

## User Stories

1. As a designer who chose Java for a Service, I want Spring Boot and Quarkus offered first among the frameworks, so that I do not scroll past JavaScript and Python ones.
2. As that designer, I want Next.js, Django and the others greyed and after every choice that fits, so that I still see the whole catalog.
3. As a designer who chose NestJS, I want Node.js and Bun first in the Runtime grid and the others greyed, so that the right ones stand out.
4. As a designer changing my mind, I want to click a greyed Skin and get it, with the Runtime it does not run on cleared, so that I need not clear it first.
5. As that designer, I want a tooltip on a greyed choice saying what it runs on and what choosing it clears ("Runs on Node.js, Bun: choosing it clears Java"), so that the click holds no surprise.
6. As a designer, I want one undo to bring back both the old Skin and the old Runtime, so that a wrong click costs one step.
7. As a designer, I want external services (Stripe, SendGrid…) and products without a language (Kiwix, GitHub) always available, so that a Runtime never hides them.
8. As a designer choosing an external service or such a product, I want the Runtime section gone and the Runtime cleared, since nobody picks what Stripe runs on.
9. As a designer with a Go or Rust Service, I want Go and Rust frameworks to choose from (Gin, Echo, Axum, Actix Web), and ASP.NET Core for .NET, Flask for Python, Symfony for PHP, so that every Runtime has frameworks.
10. As a designer with a section of more than five Skins, I want its folded view to show five that fit (the common ones that fit, then others that fit), so that the shortcut stays useful whatever the Runtime.
11. As a designer, I want the greyed choices of a long section only behind "Show all", and the section's search to list matches that fit first, so that the order is the same everywhere.
12. As a designer with a Rust Job, I want its Skins section to say "None runs on Rust" rather than vanish or look broken, so that I understand why nothing is offered.
13. As a designer with a Skin that runs on several Runtimes (Apache Spark: Java, Python; Temporal: all but Rust), I want each of those to fit.
14. As a designer opening an older Project with a NestJS on Java, I want it left as it is, shown with the greyed current choice, until I change one side.
15. As an agent over MCP, I want an incompatible pair refused with the Runtimes the Skin runs on ("NestJS runs on nodejs, bun."), so that I can fix my call.
16. As an agent, I want a Runtime refused on a Component whose Skin takes none ("Stripe takes no runtime."), so that the diagram stays coherent.
17. As an agent, I want a call that changes neither the Skin nor the Runtime (a rename) to go through on an older incompatible pair, so that old Projects stay editable.

## Implementation Decisions

### The compatibility table, in `packages/model`

- Shared by the app and the server, next to the Skin ids: each Service or Job Skin with a language maps to the Runtimes it runs on.

| Skins                                                                                   | Runtimes     |
| --------------------------------------------------------------------------------------- | ------------ |
| Next.js, Nuxt, SvelteKit, Svelte, React, Vue, Angular, NestJS, Express, Fastify, BullMQ | Node.js, Bun |
| Spring Boot, Quarkus, Spring Batch                                                      | Java         |
| Django, FastAPI, Flask, Celery, Airflow                                                 | Python       |
| Laravel, Symfony, Laravel Horizon                                                       | PHP          |
| Rails, Sidekiq                                                                          | Ruby         |
| ASP.NET Core, Hangfire                                                                  | .NET         |
| Gin, Echo, Caddy                                                                        | Go           |
| Axum, Actix Web, Vaultwarden                                                            | Rust         |
| Apache Spark                                                                            | Java, Python |
| Temporal                                                                                | all but Rust |

- A Service or Job Skin missing from the table takes no Runtime: the external services, Kiwix and GitHub. It fits any Runtime, and choosing it clears the Runtime.
- A small interface answers the three questions the app and the server ask: the Runtimes a Skin runs on (or that it takes none), whether a Skin and a Runtime go together, and whether a Skin takes a Runtime.

### New framework Skins

- ASP.NET Core, Gin, Echo, Axum, Actix Web, Flask, Symfony, in the Frameworks section, grouped by language with the others.
- Logos from Simple Icons where it has one (dotnet, gin, actix, flask, symfony); Echo and Axum, absent from it, get initials on their brand color, as SendGrid and Twilio do.
- New Skin ids are additive: an older app reads them as no Skin (ADR 0009).

### The Project document

- Setting a Skin clears a Runtime it does not run on, and any Runtime when the Skin takes none; setting a Runtime clears a Skin that does not run on it. Each is one transaction, so one undo step.
- Reading a document changes nothing: an existing incompatible pair stays until one side changes.

### The pickers

- The grid ordering gains a notion of fit: given what fits, each section lists its choices that fit before the others, which are greyed.
- Short section (five choices or fewer): all shown, fitting first, greyed after.
- Long section, folded: the common choices that fit, filled up to five with other choices that fit, plus the current choice even if greyed. Unfolded: then every greyed one. A search lists its fitting matches first.
- A section with no fitting choice keeps its heading and says "None runs on <Runtime>"; its greyed choices show as above (at once when short, behind "Show all" when long).
- A greyed choice is clickable and has the tooltip "Runs on <Runtimes>: choosing it clears <the other choice>".
- The Runtime grid does the same against the chosen Skin.
- The Runtime section is hidden when the Skin takes no Runtime, unless an older document still has one set, so that it can be cleared.
- No "show all regardless" switch.

### MCP

- `add_component` and `set_component` refuse a Skin and Runtime that do not go together, after the call: "NestJS runs on nodejs, bun." or "Stripe takes no runtime.". Nothing is written.
- Only a call that sets the Skin or the Runtime is checked, so an older incompatible pair can still be renamed or moved.

## Testing Decisions

- Tests go through the highest seams, on behaviour, not on how it is built:
  - the compatibility interface of `packages/model`, against the table above (a few rows, the multi-Runtime Skins, the Skins that take none);
  - the Project document: setting each side clears the other when needed, one undo restores both, reading leaves an old pair alone;
  - the grid ordering function: short and long sections, folded and unfolded, search, the current greyed choice, a section with nothing that fits;
  - the MCP write tools: both refusals, their messages, and a rename on an old pair.
- Prior art: the existing tests of `shownSections`, of the Project document's setters with undo, and of the MCP write tools' refusals (`requireLook`).
- A by-hand browser run of the pickers (Java then NestJS, a Rust Job, Stripe on a Service with a Runtime), not in CI.

## Out of Scope

- Hosting and Provider coherence (a Vercel Hosting on Java, for instance).
- Runtimes for Components other than Services and Jobs.
- Versions of a Runtime or a framework.
- Fixing existing incompatible pairs on load.

## Further Notes

- GLOSSARY.md: the Runtime and Skin entries say that a Skin with a language runs on given Runtimes, and that an external service takes none.
- No ADR: the table is data, easy to change.
