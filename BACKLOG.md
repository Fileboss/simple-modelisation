---
title: Backlog
tags: [backlog]
---

# Backlog

## In progress

## To do

- Model cleanups: edges() without reading every node again, pasteable once per paste, one bounding-box helper
- MCP bookkeeping: reads that store the document again, MCP loads outside the sync's document count, one shared size check for MCP writes and the sync
- SQL generation options (ON DELETE / ON UPDATE) and other databases
- Custom Skins
- Keyboard ways to resize a Zone, an Area or a Note and to move a Connection's label
- Selecting several elements by touch (a selection mode or a lasso)
- Zone colors, and Zones in Tidy up options (direction, spacing)
- French UI
- Revoke a Share link for everyone (needs Project owners)
- End-to-end tests in CI (Playwright), once the product settles; until then they are run by hand per item
- Canvas performance on large Diagrams: keep unchanged node and edge objects between updates instead of rebuilding them all
- More external services: Amazon SES, a search by kind ("email" finds SendGrid), kinds without a brand (Email, Payment, Auth, Monitoring, AI)
- A Connection touching a Message queue asynchronous by default
- A shorter Hosting choice (7 today), with a search past 5 as elsewhere
- MCP layout: `add_note` with `near` can cover Connections; a Connection keeps its Anchors when its boxes are moved, which can draw odd lines
- UML images: the multiplicities sit across the edge of the classes and hide the first letters of Attributes (Merise is fine)
- A new README screenshot: the current one shows the former look

## Done

- push-up-nullable-foreign-key: an Inheritance pushed up no longer makes a child's 1,1 Association NOT NULL for the other children
- [mcp-png-export](docs/specs/mcp-png-export/): `export_diagram` as PNG, in the answer for agents to see what they drew, with a link to a sharper one
- [connection-steps](docs/specs/connection-steps/): numbered Steps on Connections, to read a journey through the system, with parallel Steps, insertion and closing of gaps, on the canvas, in the images and over MCP
- [tab-sync-cost](docs/specs/tab-sync-cost/): each edit stored and sent at most twice however many tabs, a join answered by one tab, a deletion that wins over an edit in another tab
- [mcp-usability](docs/specs/mcp-usability/): MCP arguments refused rather than ignored, compact reads whose values the tools take back, images as short-lived links, Notes placed beside their element, tool hints and server instructions
- [visual-unity](docs/specs/visual-unity/): shared sizes, radii and shadows, two looks for a chosen option instead of five, SVG icons in place of characters, aligned palettes and Attributes, the app's name on the home page
- [accessibility](docs/specs/accessibility/): drawing with the keyboard, arrow-key moves that are saved, names for screen readers, readable colors, bigger targets
- ui-fixes: fixes from the UI review: deleting a Project asks with the focus on Cancel, a header that keeps its height, Tidy up says when it fails, a 404 for a bundle that is gone, buttons in an empty Project
- [runtime-skin-coherence](docs/specs/runtime-skin-coherence/): Skins and Runtimes that go together: what fits first, the rest greyed at the end, a greyed choice clears the other side; ASP.NET Core, Gin, Echo, Axum, Actix Web, Flask and Symfony; MCP refuses a pair that does not fit
- canvas-ux: Connections that find room between close boxes and drop tiny steps, a box around Persons, a new Connection selected with its choices first, the Hosting toolbar out of the way; no Hosting or Provider on a Client, no Hosting on a Disk; 25 Database products and 5 kinds, searched by kind too; a search per section of more than 5 choices; a Job's kind: Cron, Worker or Batch
- [async-jobs-saas](docs/specs/async-jobs-saas/): asynchronous Connections drawn dashed, a Job Component type, Skins of external services, also over MCP
- transparent-export: a Transparent Background choice in the Export menu, for the PNG, the SVG and the zip
- deleted-project-note-overflow: a Project deleted just before a reload stays deleted, instead of coming back, sometimes empty; a Note's text stays on its paper in images, wrapped as on screen
- [diagram-tabs](docs/specs/diagram-tabs/): the Diagrams' tabs redrawn: the kind as a picture, a clear open tab, deleting no longer looks like closing
- [example-project](docs/specs/example-project/): `EXAMPLE_PROJECT=on` gives each browser its own example Project, a festival's ticketing in both kinds of Diagram
- peer-drag-jump: a node dragged or resized here keeps its place and size through a peer's edit, until the drop saves it
- [cross-tab-sync](docs/specs/cross-tab-sync/): browser tabs pass their edits to each other, for the Project list and open Projects
- [mcd-views](docs/specs/mcd-views/): SQL Views drawn on an MCD, linked to what they read, in the script, the MLD, both Notations and over MCP
- readme-screenshot: a screenshot in the README, an MCD of the app's own data model
- slim-readme-tests: a short README that presents the app, deployment details in `docs/deploy.md`; fewer, denser unit tests
- [storage-limits](docs/specs/storage-limits/): a server with storage cannot be filled: limits by IPv6 /64, a cap on the total, opt-in expiry
- [mcd-show-types](docs/specs/mcd-show-types/): a switch showing the PostgreSQL types in the boxes of an MCD, in grey italics, also over MCP
- json-blob-types: JSON and Blob Data types for the Attributes of an MCD, JSONB and BYTEA in PostgreSQL, also over MCP
- [connection-anchors](docs/specs/connection-anchors/): the ends of a Connection moved between 12 Anchors per Component, or to another Component, in the app, the images and over MCP
- [connection-labels](docs/specs/connection-labels/): Connection labels moved along their line and wrapped, in the app, the images and over MCP
- reorder-tabs: the Diagrams' tabs dragged into another order
- [react-flow-13](docs/specs/react-flow-13/): React Flow 12 to 13, the canvas looking and behaving as before
- palette-help: the explanations of the palettes and the properties hidden behind an i button
- [mcd-areas](docs/specs/mcd-areas/): free colored Areas with a label behind an MCD, in the app, the exports and over MCP
- mcp-fold-set-component: set_skin, set_hosting, set_provider, set_runtime and set_disk_kind become fields of set_component (37 to 32 MCP tools)
- [duplicate-diagram](docs/specs/duplicate-diagram/): duplicate a Diagram, from its tab, the phone menu and over MCP
- [sql-constraints](docs/specs/sql-constraints/): UNIQUE, CHECK, named foreign keys and COMMENT ON, in the panel, the SQL and over MCP
- [mcp-batch-attributes](docs/specs/mcp-batch-attributes/): set_attribute, remove_attribute, delete_diagram, export_project and an all-or-nothing batch over MCP
- [note-resize](docs/specs/note-resize/): Notes can be made wider or narrower; other elements later
- [tidy-up-rework](docs/specs/tidy-up-rework/): a tighter Tidy up that places Notes too, vertical for MCDs, and an MCP tool to move elements
- [mcd-svg](docs/specs/mcd-svg/): MCDs as plain SVG (Merise and UML), over MCP, in the app and in the all-diagrams zip
- thin-borders-zoomed-out: MCD box borders stay one screen pixel wide when zoomed out, instead of losing pieces on a non-Retina screen
- stop-sharing-copy: Stop sharing keeps the original until the Local copy is read back from storage with the same content
- [malformed-documents](docs/specs/malformed-documents/): a malformed entry in a Shared Project is left out, with a banner, instead of breaking the app for every Participant
- collapsible-panels: on a wide screen, the palette and the properties fold into thin rails (Cmd/Ctrl+\ for both), remembered per browser
- [mobile-layout](docs/specs/mobile-layout/): the canvas first on phones, Palette, Panel and SQL as drawers; tap to place, big handles, long-press menu on touch screens
- [relative-identifier](docs/specs/relative-identifier/): Entities identified relative to others, a 1,1 Leg marked R, in the MLD, both Notations and MCP
- [entity-inheritance](docs/specs/entity-inheritance/): parent and child Entities with X / T / XT, three MLD translations, both Notations, MCP
- [cif-constraints](docs/specs/cif-constraints/): CIFs on N-ary Associations, drawn as in Looping, in the MLD and over MCP
- [nary-associations](docs/specs/nary-associations/): Associations between three Entities or more, in both Notations, the MLD and MCP
- sql-name-line-breaks: a line break in an Entity, Association or Diagram name no longer escapes the `--` comments of the PostgreSQL script
- v0.1 release: CHANGELOG and the v0.1.0 tag
- github-settings: v0.1, GitHub rulesets on main and v* tags, merge commits only, Actions pinned by commit and read-only
- [pre-release-fixes](docs/specs/pre-release-fixes/): v0.1, fixes from the global review: Safari cut, Note editing, static cache, documents per address, paste
- [relay-limits](docs/specs/relay-limits/): v0.1, bound what one client can do to a public relay: documents per address, message and Presence size, true document size, malformed peer fields, proxy-only deployments
- [export-legend](docs/specs/export-legend/): v0.1, a Legend in exported images of System design diagrams (Flows, Providers, Hostings, Runtimes), with a toggle
- [copy-paste](docs/specs/copy-paste/): v0.1, copy, cut, paste and duplicate on the canvas, through the system clipboard
- [notes](docs/specs/notes/): v0.1, sticky Notes on the canvas in five colors, in System design diagrams and MCDs
- [people](docs/specs/people/): v0.1, a Person Component type drawn as a silhouette, with role Skins (Customer, Admin, Partner, Support)
- selection-gestures: drag on the background selects, Shift+click adds, Delete, Cmd/Ctrl+A, Escape; Space+drag pans
- [drag-and-snap](docs/specs/drag-and-snap/): drop where the preview shows, snap to neighbours with guides, straight Connections
- [connection-flow](docs/specs/connection-flow/): a Flow on Connections (Read, Write, Read/Write), the arrow from who initiates
- [service-runtime](docs/specs/service-runtime/): a Runtime badge on Services, Service Skins as frameworks and products, Client Skins as devices
- [image-hardening](docs/specs/image-hardening/): v0.1, a minimal runtime image pinned by digest, HEALTHCHECK on /health, the public compose hardened, a smoke test at the tag
- [app-hardening](docs/specs/app-hardening/): v0.1, the exposed server hardened for a public relay
- [relay-mode](docs/specs/relay-mode/): sharing without server storage, for a public deployment
- [svg-export](docs/specs/svg-export/): System design diagrams as plain SVG, over MCP and in the app
- [component-type-picker](docs/specs/component-type-picker/): change a Component's type in the panel
- [set-component](docs/specs/set-component/): set_component MCP tool (type, name, place)
- [zone-provider](docs/specs/zone-provider/): a Provider on a Zone, taken by the Components inside it
- [skin-picker](docs/specs/skin-picker/): recommended Skins and Providers first, show all, search; Self-hosted Provider
- [disk-component](docs/specs/disk-component/): Disk Component type (HDD, SSD, NVMe, USB)
- [more-skins](docs/specs/more-skins/): Caddy, Bun, Python, Rust, Vaultwarden, Tailscale, AdGuard… Skins
- [stop-sharing](docs/specs/stop-sharing/): stop sharing a Project on this device, keeping a Local copy
- [hosting-provider](docs/specs/hosting-provider/): Provider (AWS, OVHcloud, Hetzner…) as a second badge on Components
- [grouping-zones](docs/specs/grouping-zones/): Zones (region, VPC, subnet) grouping Components in System design diagrams
- [image-export](docs/specs/image-export/): a Diagram as a PNG or SVG image
- trackpad-gestures: two fingers pan, pinch zooms, Cmd/Ctrl+wheel zooms
- bidirectional-tidy: Tidy up keeps A→B and B→A on one shared route (a two-way arrow)
- [label-placement](docs/specs/label-placement/): Connection labels never overlap each other or boxes
- [component-hosting](docs/specs/component-hosting/): Hosting badge and picker on Components, MCP set_hosting
- deps-hygiene: typescript-eslint 8.73 (fixes the minimatch alert), @types/node 26
- [orthogonal-routing](docs/specs/orthogonal-routing/): ELK layout, right-angle routes, tighter MCDs
- [auto-layout](docs/specs/auto-layout/): Tidy up button and layout_diagram tool, routed Connections and Legs
- [mcp-server](docs/specs/mcp-server/): AI agents read and edit Shared Projects over MCP
- [uml-notation](docs/specs/uml-notation/): Merise / UML switch per MCD, editable class diagram
- [postgres-sql](docs/specs/postgres-sql/): Attribute Data types, MLD and PostgreSQL script under every MCD
- [live-presence](docs/specs/live-presence/): Participants' avatars, cursors and selections on Shared Projects
- [realtime-sync](docs/specs/realtime-sync/): Shared Projects synced in real time, Share links
- [v1-core](docs/specs/v1-core/): Projects, System design diagrams and MCDs, local only
