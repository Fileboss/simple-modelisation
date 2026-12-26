---
title: Changelog
tags: [changelog]
date: 2026-11-20
---

# Changelog

## v0.7.0 — 2026-12-26

Diagrams drawn from the keyboard, one visual language across the app, asynchronous Connections and external services, and MCP tools that say when they are misused.

### Added

- Draw with the keyboard: place an item of the palette with Enter, move the selection with the arrows, link it with "Connect to", go to its properties with Enter and back with Escape
- A palette item can be clicked, then placed with a click on the canvas
- System design: asynchronous Connections, drawn dashed; a Job Component type, with its kind (Cron, Worker, Batch); Skins of external services (Stripe, SendGrid…) and more Database products; also over MCP
- System design: Skins and Runtimes that go together come first, the others are greyed; a search in every long section
- Export: a Transparent Background choice for the PNG, the SVG and the zip
- MCP: `set_entity` renames; `int`, `bool` and `string` are accepted as Data types; the tools carry MCP's hints (read only, destructive, idempotent)

### Changed

- **MCP answers have a new shape**, to follow in scripts that read them: `get_diagram` is compact, leaves out empty fields and writes a Data type as `text(120)`; `export_diagram` answers a link to each image, valid 15 minutes, instead of the SVG (`inline: true` still gives it). Behind a reverse proxy, `https` links need `TRUST_PROXY=true` (docs/deploy.md)
- MCP: an unknown argument is refused, naming those accepted, instead of being ignored; so is a pair of Skin and Runtime that do not go together
- MCP: `add_note` with `near` puts the Note beside its element, and says when there is no room
- Controls, menus, icons and palettes share one look; colors used as text are readable, on the canvas and in the images; buttons are 44px high for a finger
- Elements, fields and buttons have names for screen readers, which hear what the keyboard did and changes of the sync status
- Connections find room between close boxes; a Person has a box; Clients take no Hosting or Provider, and Disks no Hosting
- MCDs: no more warning for an Inheritance child that only has the `id` every Entity starts with

### Fixed

- Deleting a Project, a second Enter no longer deletes it for good
- A Project deleted just before a reload stays deleted
- Leaving the query of a View no longer puts back the one another Participant had just replaced
- The header keeps its height and all its buttons on a narrow window or a tablet
- Tidy up says when it fails
- A Note's text stays on its paper in images
- After an update of the server, a tab opened before gets a 404 for a missing script, not a page
- Security: Node 26.15.1, which fixes a critical vulnerability (CVE-2026-143945), and hono 4.13.28

## v0.6.0 — 2026-12-19

SQL Views on MCDs, an example Project for newcomers, redrawn tabs, and browser tabs that stay in step.

### Added

- MCDs: Views, named PostgreSQL queries drawn beside the Entities, Associations and Views they read, with the columns they give; plain or materialized, written in the script after the tables, in the MLD, both Notations and the images, and over MCP (`add_view`, `set_view`)
- MCDs: the MLD warns when a View's query and what it is linked to disagree
- Server: `EXAMPLE_PROJECT=on`, off by default, gives each browser once its own example Project, a festival's ticketing as a System design diagram and an MCD; on in `docker-compose.public.yml`
- A Project open in several tabs of a browser shows each edit in all of them, without a reload; so does the Project list
- Enter and Space open the Diagram's tab that has the focus

### Changed

- The Diagrams' tabs are redrawn: the open one stands out, a picture shows each kind, and one New Diagram button offers both
- Deleting a Diagram from its tab asks first; with Rename and Duplicate, it is in the tab's "⋯" menu
- MCDs using Views need this version: an older one leaves them out, and refuses a JSON file holding one

### Fixed

- A node being dragged or resized no longer jumps back when someone else edits the Project
- A Project deleted in one tab no longer comes back empty from another
- On phones, a deletion to confirm or a name being typed no longer passes to another Diagram when someone else deletes the open one
- Dependencies updated for known vulnerabilities, one critical (`cross-spawn`, `minimatch`)

## v0.5.0 — 2026-12-09

Connections arranged by hand, tabs in any order, PostgreSQL types on MCDs, bounded storage, and an interface that works better from the keyboard.

### Added

- Reorder the Diagrams' tabs by drag and drop (a long press by touch, Alt+Shift+Left/Right on the keyboard)
- System design: a Connection's label is dragged along its line, or given back to the automatic placing; in the images and over MCP (`label_position`)
- System design: the ends of a Connection are moved between 12 Anchors per Component, or to another Component; in the images and over MCP (`from_anchor`, `to_anchor`, and `from`, `to` on `set_connection`)
- MCDs: JSON and Blob Data types, JSONB and BYTEA in PostgreSQL, also over MCP
- MCDs: a switch shows the PostgreSQL types in the boxes, in Merise, per browser; in the images and over MCP (`types` on `export_diagram`)
- Server: `MAX_STORAGE_MB` (1024 by default) caps the stored Shared Projects' total size; past it a new share is refused, while stored Projects keep working
- Server: `EXPIRY_DAYS`, unset by default, deletes a stored Shared Project nobody has opened for that many days
- A visible focus ring, on nodes and Notes too
- Drawers and menus close on Escape (a field first lets go of it), take the focus on open and give it back on close
- The page has a description and a theme color

### Changed

- Connection labels wider than 160px wrap, eight lines at most
- Tidy up keeps the Anchors of Connections, and leaves room for the types of an MCD, shown or not
- Projects using the JSON or Blob types need this version; an older one draws Connections without their Anchors and label places
- Server: the per-address limits count an IPv6 address by its /64, and an IPv4-mapped one as its IPv4
- The README presents the app; settings, relay mode, proxy setup and MCP are in `docs/deploy.md`
- Fit view and transitions honor `prefers-reduced-motion`
- Buttons, tabs, menu items and headings in Title Case; an import error says what to do
- Name and code fields get no spell check or autofill, and SQL and MCD names are kept out of page translation
- Controls react to a tap without the double-tap delay

## v0.4.0 — 2026-11-24

SQL constraints and Areas on MCDs, duplicated Diagrams, and fewer, clearer MCP tools.

### Added

- MCDs: UNIQUE on an Attribute or on a group of them, CHECK as an SQL expression, named foreign keys, and COMMENT ON for Entities, Associations and Attributes, in the panel, the PostgreSQL script and over MCP (`set_entity`, and new fields on `add_entity`, `add_association`, `add_attribute`, `set_attribute`, `set_cardinality`, `set_inheritance`)
- MCDs: Areas, light colored rectangles with an optional label behind the model, at any place and size, left alone by Tidy up; in the images and over MCP (`add_area`, `set_area`)
- Duplicate a Diagram, from its tab, the Diagram menu on phones and over MCP (`duplicate_diagram`)

### Changed

- MCP, breaking: `set_skin`, `set_hosting`, `set_provider`, `set_runtime` and `set_disk_kind` are gone; `set_component` sets them all, and refuses a call that changes nothing
- PostgreSQL scripts name every foreign key (`fk_<table>_<columns>` unless named)
- Projects using Areas or the new Attribute fields need this version: an older one leaves Areas out, refuses a JSON file holding one, and drops UNIQUE, CHECK and comments of an element's Attributes when it edits one of them
- The explanations of the palettes and the properties are hidden behind an i button
- MCP: a batch too big stops on the way and names the operation
- The canvas runs on React Flow 13

### Fixed

- A new Diagram always comes last
- Leaving an in-place edit untouched no longer undoes what someone else wrote meanwhile
- Malformed Attributes on a Note, Zone or CIF of a Shared Project no longer break the Diagram
- MCP: a Zone grows when a Component it holds grows, even one asked to stay in it

## v0.3.0 — 2026-11-24

MCDs as SVG, a better Tidy up, wider Notes, and more for agents over MCP.

### Added

- MCDs export as plain SVG, in Merise or UML, from the app, in the all-diagrams zip and over MCP (`export_diagram`)
- Notes can be made wider or narrower by their sides (120 to 600px), the width kept in every export, in Tidy up and over MCP (`set_note`)
- MCP: `set_attribute` and `remove_attribute` change or remove an Attribute without recreating its Entity
- MCP: `delete_diagram`, and `export_project` for the Project as the app's JSON file
- MCP: `batch`, up to 200 write operations played all or nothing and applied as one change, a later one using what an earlier one created with `{ "$ref": N }`
- MCP: `move_elements` to fix places after a layout

### Changed

- Tidy up lays Diagrams out tighter, places Notes too, and can lay an MCD out from top to bottom

### Fixed

- MCD box borders stay one screen pixel wide when zoomed out, instead of losing pieces on a non-Retina screen

## v0.2.0 — 2026-11-20

Phones and tablets, and MCDs that cover the rest of Merise.

### Added

- Phones: the canvas fills the screen under a one-line header; the palette, the properties and the SQL open as drawers from floating buttons
- Touch screens: tap a palette item then tap the canvas to place it, bigger handles to draw Connections and Legs with a finger, and a long-press menu (Properties, Duplicate, Copy, Cut, Delete; Paste here, Select all)
- Desktop: the palette and the properties fold into thin rails, one by one or both with Cmd/Ctrl+\, remembered per browser
- N-ary Associations: drag between an Association and an Entity to add a Leg; a bubble in Merise, a diamond in UML, always a table in the MLD
- CIFs on N-ary Associations, drawn as in Looping (a constraint in UML), taking the determined Entity out of the table's key
- Inheritance between Entities with X, T or XT constraints, translated into the MLD by reference, push down or push up; generalisations in UML
- Relative identifiers: a 1,1 Leg marked R keys its Entity's table by the other Entity's key first; a composition in UML
- MCP: `add_leg`, `add_cif`, `set_inheritance`, `set_inheritance_options`, `legs` on `add_association` and `relative` on `set_cardinality`

### Fixed

- A malformed entry in a Shared Project (from another version of the app or a faulty client) no longer breaks the app for every Participant: it is left out and a banner counts it
- Stop sharing keeps the Shared Project until the Local copy is read back from storage, so a full device no longer leaves an empty copy
- A line break in an Entity, Association or Diagram name can no longer escape the comments of the PostgreSQL script
- MCP writes no longer report success on an element stored under another key than its id

## v0.1.0 — 2026-11-20

The first public version.

### Added

- Projects stored locally in the browser, each holding System design diagrams and MCDs
- System design diagrams: Components (Service, Client, Database, Disk, Person…) with product Skins, Hosting and Provider badges, a Runtime on Services, Zones grouping Components, Connections with a Flow (Read, Write, Read/Write) and labels, sticky Notes
- MCDs in Merise or UML notation, with Attribute Data types, the derived MLD and a PostgreSQL script
- Canvas: Tidy up with right-angle routes, drop with snapping and guides, selection gestures, trackpad pan and pinch zoom, copy, cut, paste and duplicate through the system clipboard
- Export a Diagram as PNG or SVG, with a Legend for System design diagrams
- Shared Projects: real-time sync by Share link, Participants' avatars, cursors and selections, Stop sharing keeping a Local copy
- An MCP endpoint on `/mcp` so AI agents can read and edit Shared Projects
- A single Docker image serving the app and the sync, with SQLite storage or a public relay mode that keeps nothing on disk, hardened for public deployment
