---
title: mcd-views - SQL Views drawn on an MCD
tags: [spec, mcd, sql, mcp]
date: 2026-12-10
status: done
---

# mcd-views

Vocabulary: [GLOSSARY](../../../GLOSSARY.md) (View, MCD, Entity, Association, MLD, Check, Comment, Notation, Tidy up). Decisions: [ADR 0012](../../adr/0012-views-free-sql-columns-scanned.md), [ADR 0010](../../adr/0010-free-sql-checks-contained.md); format: [ADR 0009](../../adr/0009-additive-format-changes-after-v0-1.md).

## Problem Statement

A developer modeling a database in an MCD cannot show the views their schema needs (an order summary, active customers, a reporting table). They live in a separate SQL file, invisible beside the Entities they read, forgotten in the generated script, and nothing says when renaming an Entity breaks one.

## Solution

A View: a box on the MCD holding a named PostgreSQL query, joined by dashed read links to the Entities, Associations and other Views it reads. The box lists the query's columns as far as a scan can read them. The script writes every View after the tables, in dependency order, as `CREATE VIEW` or `CREATE MATERIALIZED VIEW`; the MLD lists what each reads and warns when the query and the links disagree. Edited in the panel and over MCP.

## User Stories

1. As a developer, I want to add a View to an MCD with a name and a `SELECT`, so that the script creates it with the tables.
2. As a developer, I want to link a View to the Entities, Associations and Views it reads, so that the diagram shows where its data comes from.
3. As a developer, I want the View's box to list its columns, so that I can read the diagram without opening the SQL.
4. As a developer, I want a warning when my query names a table the View is not linked to, or a linked element that names no table, so that a rename or an Inheritance change does not break the View silently.
5. As a developer, I want to mark a View materialized, so that the script makes it a materialized view.
6. As a developer, I want Views reading other Views to come out in the right order, and a cycle to be reported, so that the script runs.
7. As a developer, I want a View drawn in both Notations and in the images, so that it is part of the model I share.
8. As a Participant of a Shared Project, I want a query that could escape its `CREATE VIEW` refused, so that pasting the script from a shared Project into a real database stays reasonably safe.
9. As an AI agent, I want to add, change and read Views over MCP, so that I can model them as a person does.

## Implementation Decisions

- **Node** `view`, on MCDs only (additive, ADR 0009): `name`, `sql`, `materialized?: true`, `comment?`, position. Refused on a System design diagram. An older app leaves Views out of a Shared Project and refuses a file holding one.
- **Edge** `reads`, from a View (source) to an Entity, an Association or another View (target), drawn dashed, ending in an open arrow on the target. At most one per pair; not from a View to itself. Drawn from the View's handles like a Leg; removable from the panel. Deleting the target removes the link; pasting a View without its target drops the link.
- **Query** (ADR 0012): starts with `SELECT` or `WITH` (case-insensitive, after leading spaces); up to 4,000 characters; line breaks kept. Refused with its reason, as for Checks, when it holds `;`, `--`, `/*`, `$` or a backslash outside quotes, an escape string, unbalanced parentheses or quotes, or control characters other than line breaks and tabs. The previous text is kept when refused. Re-checked on reading; a View whose query fails is left out of the script with a warning.
- **Columns**: scanned from the top-level `SELECT` list (the first one of the query's main `SELECT`, after a `WITH`): split on top-level commas up to the top-level `FROM`; each column is its alias after `AS`, else a trailing bare name (`o.total` gives `total`), else `?`. `*` and `t.*` show as written. A pure function in the model package, used by the box, the SVG and MCP. No types, even with Show types on.
- **Name**: snake_case in the script, like tables. A name that collides with a table or another View of the MCD is a warning and the View is left out of the script. Name rules (length, line breaks) as for Entities.
- **MLD**: Views are not tables. Each gives a line `view_name = (read_a, read_b)` after the tables, drawn in italics. Warnings, with names read outside string literals as `namesColumn` reads them: the query names a table or View of the MCD it is not linked to; a linked element has no table (an Entity pushed down or up by an Inheritance, an Association that becomes foreign keys); a linked element's table or View name does not appear in the query. Names unknown to the MCD (a function, a column, a table of another schema) are not checked. A cycle among reads links is a warning and its Views are left out.
- **Script**: after every table, constraint and `COMMENT ON` of the tables: `CREATE [MATERIALIZED] VIEW name AS\n<sql>;` in dependency order, then `COMMENT ON [MATERIALIZED] VIEW` when set.
- **Drawing**: Merise: a box with a dashed border, a header with a view marker and the name, the columns below, like an Entity. UML: a class with `«view»` above the name, dashed border. Same in the SVG and PNG exports. Copied, pasted, duplicated, moved, selected like an Entity.
- **Tidy up**: Views are layered along their reads links like Entities along their Legs.
- **Panel**: name, Comment, Materialized switch, the query in a multi-line monospace field with the refusal reason under it, the list of read links with a remove button, the scanned columns with a hint when one is `?` ("add AS name").
- **MCP**: `add_view` (name, sql, materialized, reads, place) and `set_view` (name, sql, materialized, comment, reads replacing the list). `get_diagram` lists `views` with their `reads` and scanned `columns`; `get_mcd_sql` includes them; `move_elements`, `delete_elements` and `layout_diagram` take them. 36 tools.

## Testing Decisions

Test behaviour at the highest seams, which already exist:

- **The Project document module** (prior art: the Area and constraint tests): add, change, refusals with reasons, bounds, bad values from a file or a peer, refused on a System design diagram, reads links (one per pair, no self, removed with the target), file and paste.
- **The column scan**: a table of queries and their columns (aliases, qualified names, `*`, expressions, `WITH`, nested `SELECT`s, quoted strings with commas).
- **MLD and script** through `deriveMld` and the PostgreSQL script (prior art: the SQL tests): order, materialized, comments, every warning, a cycle, name collisions, an Inheritance that removes a read table.
- **SVG** in both Notations (prior art: the MCD SVG tests): drawn, escaped.
- **Tidy up**: a View placed in a layer after what it reads.
- **MCP** through the endpoint (prior art: the MCP tests): add, set, get, SQL.
- By hand, not in CI: drawing read links, editing the query, both Notations, a phone.

## Out of Scope

Views on System design diagrams; structured Views built from Attributes; checking columns against the tables; column types; indexes and `REFRESH` for materialized views; `CREATE OR REPLACE`, `WITH CHECK OPTION`, security barriers; other SQL targets.
