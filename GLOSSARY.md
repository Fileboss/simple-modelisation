---
title: Glossary
tags: [glossary]
date: 2026-11-16
---

# simple-modelisation

A lightweight, collaborative web app where developers draw system architectures and database models.

## Workspace

**Project**:
The unit people open, share and collaborate on; it holds any number of Diagrams.
_Avoid_: Workspace, file, document

**Shared Project**:
A Project its owner chose to share: it syncs with the server and anyone holding its Share link can edit it.
_Avoid_: Public project, online project

**Local Project**:
A Project that exists only in this browser; nothing of it leaves the device.
_Avoid_: Private project, offline project

**Example project**:
A Local Project a server can give once to each browser, to show both kinds of Diagram; from then on it is the Participant's own, like any other.
_Avoid_: Demo, template, sample

**Share link**:
The URL that opens a Shared Project; holding it is what grants edit access.
_Avoid_: Invite, public URL

**Participant**:
A person currently connected to a Shared Project, known by a display name and a color chosen in their browser.
_Avoid_: User, member, collaborator, account

**Presence**:
What a Participant shows others while connected: the Diagram they are on, their cursor and their selection; it is never stored.
_Avoid_: Status, activity

**Diagram**:
One canvas inside a Project, of exactly one kind: System design diagram or MCD.
_Avoid_: View, board, page, sheet

## System design

**System design diagram**:
A Diagram of Components joined by Connections, describing the architecture of a system.
_Avoid_: Architecture diagram, infra diagram

**Component**:
A box on a System design diagram standing for one part of the system; it has a Component type and optionally a Skin.
_Avoid_: Node, block, service (a Service is one Component type)

**Component type**:
The generic role of a Component: Person, Client, Service, Job, Database, Cache, Message queue, Gateway, Object storage or Disk.
_Avoid_: Category, kind

**Service** and **Client**:
Diagrams take the server's point of view. A Service is software the system runs or calls: a web app, even a front end, or an external service such as Stripe; a Client is what the end user runs it in: a web browser, a phone, a desktop. A Client has no Hosting nor Provider: it is in its user's hands.
_Avoid_: Front end, back end (a front end served by Node.js is a Service)

**Job**:
A Component type for software that runs on a schedule or on work it is given (a cron, a batch, a queue worker) rather than answering calls, which a Service does. Its Job kind says what sets it to work: Cron (the clock), Worker (messages on a queue, running all the time) or Batch (a batch of work, then it stops). Its Skin is what runs it (Celery, Airflow), its Runtime what executes its code.
_Avoid_: Task, worker, cron (kinds of Job)

**Person**:
A Component type for someone who uses or runs the system (a customer, an admin, a partner, support), drawn as a silhouette over its name; its Skins are roles. A Person has no Hosting, Provider or Runtime; the device or software it uses is a Client.
_Avoid_: User (also an account or a table), actor

**Disk**:
A Component type for physical storage attached to a machine (an HDD, an SSD, an NVMe drive, a USB disk), as opposed to Object storage reached over the network; its Disk kind says which. Hardware, it has a Provider but no Hosting.
_Avoid_: Volume, drive, storage (Object storage is another Component type)

**Skin**:
A product or a framework applied to a Component (PostgreSQL on a Database, Next.js, Vaultwarden or Stripe on a Service, Android on a Client), or the kind of a Database whose product is not chosen (SQL, Graph), changing its logo, color and displayed name but not its Component type.
_Avoid_: Theme, technology, vendor

**Runtime**:
What executes the code of a Service or a Job on the server: Node.js, Bun, Java, .NET, Python, PHP, Ruby, or the language for a native binary (Go, Rust). Shown as a Service's logo when it has no Skin, else as a badge beside its Skin (Next.js on Bun); always a badge on a Job. A Skin with a language runs on given Runtimes (NestJS on Node.js or Bun, Apache Spark on Java or Python): choosing one that does not fit the other clears it. An external service (Stripe) takes no Runtime.
_Avoid_: Language, platform, stack

**Hosting**:
Where a Component runs, from the most concrete to the most abstract: Bare metal, VM, Docker, Kubernetes, Managed, Serverless or External; shown as a badge on the Component.
_Avoid_: Infra type, deployment, environment

**Provider**:
Whose infrastructure a Component runs on: a company such as AWS, OVHcloud or Hetzner, or Self-hosted for one's own machines; shown as a badge beside the Hosting, which says how it runs there, except for an External service, which is its own provider. A Zone can have one too, which the Components inside it take unless they have their own.
_Avoid_: Cloud, vendor, host

**Zone**:
A named area of a System design diagram grouping the Components drawn inside it, such as a region, a VPC or a subnet; Zones can nest, and a Component belongs to the innermost Zone its box lies in.
_Avoid_: Group, container, boundary, cluster (a Kubernetes cluster is one thing a Zone can stand for)

**Note**:
Free text on a sticky note, placed anywhere on a Diagram to explain it (a schedule, a constraint), in one of five colors, as wide as one chooses, as tall as its text; not part of the system it describes: no Connections, ignored by the MLD; Tidy up keeps it beside the element nearest it.
_Avoid_: Comment (a remark on a document), annotation, label (a Connection's text)

**Connection**:
A directed arrow between two Components, from the one that initiates (the caller, the client) to the one it reaches, with an optional label such as the protocol and an optional Flow.
_Avoid_: Link, edge, flow (a Flow is what a Connection's data does)

**Asynchronous Connection**:
A Connection whose initiator does not wait for an answer (an event, a message on a queue), drawn dashed; whatever its Flow and its label.
_Avoid_: Event, stream, dashed line

**Step**:
A number on a Connection telling when a journey through the system goes over it; a Connection may have several, and two Connections with the same one happen at the same time. A Diagram has one journey.
_Avoid_: Order, sequence number, rank

**Anchor**:
One of twelve points on a Component's border, three per side, that an end of a Connection can be attached to; without one, the end goes where the sides face each other.
_Avoid_: Port, handle

**Flow**:
What a Connection's data does, seen from the initiator: Read (the data comes back), Write (the data goes to the target) or Read/Write; it colors the Connection and names it in its label.
_Avoid_: Direction (the arrow's direction is always who initiates), access, mode

**Tidy up**:
Arranging a whole Diagram automatically in layers along its Connections or Legs, from left to right, or from top to bottom on an MCD set to vertical; each Note follows the element it lies beside.
_Avoid_: Auto-layout, arrange (the code's word), format

**Legend**:
The key in an exported image of a System design diagram, naming the Flows, the dashes of asynchronous Connections, the Providers, Hostings and Runtimes its marks stand for; only those the image shows.
_Avoid_: Key, caption

## Data modeling (Merise)

**MCD**:
A Diagram holding a Merise conceptual data model: Entities joined by Associations.
_Avoid_: ERD, schema, database diagram

**Entity**:
A thing the data model records, drawn as a box listing its Attributes.
_Avoid_: Table, class

**Attribute**:
A named property of an Entity or an Association.
_Avoid_: Field, column

**Data type**:
The conceptual type of an Attribute (Integer, Text, Date, JSON, Blob, Auto-increment…), independent of any database; each SQL target translates it.
_Avoid_: Column type, SQL type

**Identifier**:
The Attribute(s) that uniquely identify an Entity, shown underlined.
_Avoid_: Primary key, ID

**Unique group**:
Two Attributes or more of an Entity whose values are unique together.
_Avoid_: Composite key, unique index

**Check**:
An SQL condition an Attribute's values must meet, written in the script as a CHECK.
_Avoid_: Validation, rule

**Comment**:
What an Entity, an Association or an Attribute means, kept in the database by the script (COMMENT ON); not drawn.
_Avoid_: Description, Note (the sticky note on a Diagram)

**Relative identifier**:
An Entity identified within another: its 1,1 Leg is marked R, and its table's key starts with the other Entity's key.
_Avoid_: Weak entity, identifying relationship (other notations' words)

**Association**:
A named relationship between two Entities or more (the same Entity may appear twice: reflexive), possibly carrying Attributes.
_Avoid_: Relation, relationship, link

**N-ary Association**:
An Association with three Legs or more (a ternary has three); its MLD is always a table.
_Avoid_: Multi-association, complex relation

**CIF**:
A functional integrity constraint on an N-ary Association: the Entities on some of its Legs (determinants) fix the one on another (determined), which the MLD then leaves out of the table's key.
_Avoid_: Functional dependency, FD

**Leg**:
The line joining an Association to one of its Entities, labelled with a Cardinality.
_Avoid_: Link, edge, branch

**Cardinality**:
The min,max count on a Leg: one of 0,1 / 1,1 / 0,n / 1,n.
_Avoid_: Multiplicity (the UML Notation's word for it)

**Inheritance**:
A parent Entity specialised by child Entities, which share its Attributes and Identifier; constrained X (exclusion), T (totality) or XT (partition), and translated into the MLD by reference, push down or push up.
_Avoid_: Generalisation (the UML Notation's word for it), subtype, is-a

**Area**:
A light colored rectangle behind an MCD, with an optional label, to point at a part of it; it holds nothing, and neither Tidy up nor the MLD knows it.
_Avoid_: Zone (which holds the Components inside it), group, frame

**View**:
A named SQL query over an MCD's tables, drawn beside the Entities it reads and written into the script as a view; optionally materialized. Its query is PostgreSQL, like a Check.
_Avoid_: Query, derived table, Diagram (a Diagram is never a View)

**MLD**:
The relational model derived from an MCD: its tables, their columns, primary keys and foreign keys, written in Looping's textual notation.
_Avoid_: Schema, physical model, ERD

**Notation**:
The visual convention an MCD is rendered in: Merise (Looping style) or UML class diagram; the model is the same.
_Avoid_: Style, mode
