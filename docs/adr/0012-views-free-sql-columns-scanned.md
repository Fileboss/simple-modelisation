---
title: Views are free SQL, contained, their columns scanned
tags: [adr]
date: 2026-12-10
status: accepted
---

# Views are free SQL, contained, their columns scanned

A View on an MCD could be structured (a starting Entity, Associations to follow, Attributes to tick) or free SQL. We chose **free SQL**, as for Checks ([ADR 0010](0010-free-sql-checks-contained.md)): a structure would become a query editor with joins through N-ary Associations and Inheritances, and would still not cover aggregates, `CASE` or window functions. To keep some of what a structure gives, a View declares what it reads (Entities, Associations, other Views), and the MLD warns when its text and those links disagree on table names.

The text follows ADR 0010's containment, extended:

- It starts with `SELECT` or `WITH`, and may span several lines (up to 4,000 characters).
- It is refused when it could leave the `CREATE VIEW ... AS ...;` it is written in: `;`, SQL comments, dollar quotes, escape strings, unbalanced parentheses or quotes.
- It is PostgreSQL. Another SQL target will carry it over unchanged, with a warning.

Its columns are read from the `SELECT` list by a best-effort scan (the alias after `AS`, else the expression's last name), for the box on the canvas and for agents. They are never trusted: a column the scan cannot name shows as `?`, columns are not checked against the tables, and their types are unknown.

> [!warning] What this does not do
> A contained query can still be wrong SQL or call any function of the database. A script from a Project shared with people you do not trust is to be read before it is run.

Views are a new node type, added without migration ([ADR 0009](0009-additive-format-changes-after-v0-1.md)).
