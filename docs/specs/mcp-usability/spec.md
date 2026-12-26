---
title: mcp-usability - an MCP server that says what it did, in fewer words
tags: [spec, mcp]
date: 2026-12-25
status: done
---

# mcp-usability

Vocabulary: [GLOSSARY](../../../GLOSSARY.md). Source: an agent used every MCP tool on two throwaway Projects (about 250 calls) and reported what misled it and what filled its context.

## Problem Statement

An agent that misspells or misplaces an argument is told it succeeded: `set_entity` with a `name` answers an id and renames nothing. Two Components with the same name cannot be told apart at the ends of a Connection. A Note asked for near an element may land three elements away. Reading an MCD of 40 Entities takes 94,000 characters, of which more than half are indentation and empty fields; one small image takes 63,000.

## Solution

Arguments the tools do not know are refused. What is read can be given back as it is. Answers are compact, images come as links. The tools say which of them only read and which delete.

## Acceptance criteria

### Nothing is dropped in silence

1. An unknown argument is refused, at any depth and in a `batch`, naming it and what is accepted. An operation of a batch may repeat the batch's own `project`, not name another.
2. Every tool that changes something refuses a call that gives nothing to change.
3. `set_entity` renames an Entity or an Association; `rename_element` stays.
4. A new Attribute cannot be both in the Identifier (or auto-increment) and optional, as for a changed one.
5. `int`, `bool` and `string` are Data types; the refusal of another one, or of a size on a type that takes none, lists those that exist.

### Reading

6. Answers are JSON without indentation. In a Diagram, a field that is null, false or empty is left out of the element, which the tool's description says; the lists of elements are always there.
7. A Data type is written as the tools take it (`text(120)`, `decimal(10,2)`), and a Diagram's kind as `add_diagram` takes it (`system`, `mcd`).
8. The ends of Connections, Legs, Inheritances and CIFs are names, or ids where several elements share the name: always something the tools accept.

### Images

9. `export_diagram` answers a link to each image, on the server's own address, that works for 15 minutes without anything else to present. The link says nothing of the Project, whose id lets anyone edit it. `inline: true` puts the SVG in the answer instead.
10. An image opened from its link cannot run anything on the app's origin. Images waiting to be fetched take a bounded memory, the oldest going first.

### Placing and naming

11. `add_note` with `near` puts the Note beside its element, in the same Zone, close enough for Tidy up to keep it there; a Zone grows when it has no room. Where everything around the element is taken, the answer's `hint` says so and what to do.
12. An Inheritance child whose only Identifier is the `id` every Entity starts with gives no warning in the SQL: ignoring it loses nothing. Any other Identifier still does.

### Errors and hints

13. A list of what exists stops at 8 elements, those whose name is closest to what was asked first.
14. A failing batch says that nothing was applied, what its own operations added included. A `$ref` in the first operation says there is nothing before it.
15. Past the rate limit, the answer says so and when to try again (`Retry-After`).
16. Tools carry the MCP hints (read only, destructive, idempotent, closed world), and the server its instructions: what to read first, `batch` to build, layout last.
17. A description does not repeat the values its schema lists.

## Implementation Decisions

- One helper makes every argument object strict; the same schemas serve the tools and the batch.
- Hints follow from the tool's name (`get_`, `add_`, `set_`, `delete_`…), checked by a test over all the tools: a new tool gets them without asking.
- Images are drawn when asked for and kept in memory under a random token: a link shows the Diagram as it was then. Behind a proxy (`TRUST_PROXY`), the link uses `X-Forwarded-Proto` and `X-Forwarded-Host`.
- The Identifier kept on an Inheritance child stays in the document: only the warning goes, so a child that leaves its parent gets it back. This is in the model, so the app no longer warns either.

## Breaking changes for agents

`get_diagram`'s output (criteria 6 to 8), links in place of images (9), and refusals where arguments were ignored (1, 2, 4). Agents read descriptions on each connection, so none is configured against the former output; the Project document does not change.

## Testing Decisions

- Through an MCP client against a real server, as the existing tests; links fetched over HTTP.

## Out of Scope

- Merging tools: each pair looked at was told apart without trouble.
- `export_project` as a link: a copy to keep, asked for less often.
- Sharing icons inside an SVG, output schemas, tool titles.
