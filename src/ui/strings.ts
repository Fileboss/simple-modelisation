import { ENGLISH_PROBLEMS } from '@simple-modelisation/model/sql/constraints.ts';
import { ENGLISH_NAMES } from '@simple-modelisation/model/names.ts';
import { ENGLISH_VIEW_PROBLEMS } from '@simple-modelisation/model/sql/views.ts';

// Every UI string, in one place so a French translation can be added later.
export const strings = {
	appName: 'Simple Modelisation',
	loading: 'Loading…',
	/** Read out before an add button's label, in place of its "+". */
	add: 'Add',
	/** What a field holds, for screen readers, where no label shows; by its form name. */
	fields: {
		'project-name': 'Project name',
		'diagram-name': 'Diagram name',
		'participant-name': 'Your name',
		'component-name': 'Component name',
		'zone-name': 'Zone name',
		'connection-label': 'Connection label',
		'connection-steps': 'Steps',
		'entity-name': 'Entity name',
		'association-name': 'Association name',
		'attribute-name': 'Attribute name',
		'view-name': 'View name',
		'area-label': 'Area label'
	},
	/** Links as a screen reader names them. */
	links: {
		connection: (source: string, target: string) => `Connection from ${source} to ${target}`,
		leg: (association: string, entity: string) => `Leg from ${association} to ${entity}`,
		reads: (view: string, read: string) => `${view} reads ${read}`,
		isa: (child: string) => `Inheritance link to ${child}`
	},
	home: {
		title: 'Projects',
		tagline: 'System design diagrams and MCDs, drawn together, with their PostgreSQL script.',
		empty: 'No projects yet. Create one to start modeling.',
		newProject: 'New Project',
		addExample: 'Add the Example Project',
		exampleFailed: 'The example could not be added:',
		rename: 'Rename',
		delete: 'Delete',
		confirmDelete: 'Delete for good?',
		cancel: 'Cancel',
		updated: 'Updated',
		importProject: 'Import…',
		importFailed: 'Import failed:',
		/** Names the menu entry that makes an importable file: `menu` > `entry`. */
		importHint: (menu: string, entry: string) =>
			`Choose a project exported from Simple Modelisation (${menu} > ${entry}) and try again.`,
		shared: 'Shared',
		confirmRemove: 'Remove from my list? Others keep it.',
		remove: 'Remove'
	},
	project: {
		backHome: 'All Projects',
		notFound: 'This project does not exist, or it was deleted.',
		deletedElsewhere: 'This project was deleted in another tab.',
		noDiagrams: 'No diagrams yet. Add a System design diagram or an MCD:',
		addSystem: 'System Design',
		addMcd: 'MCD',
		newDiagram: 'New Diagram',
		diagramActions: (name: string) => `Actions on ${name}`,
		/** What the pictures of the two kinds of Diagram are called. */
		kinds: { system: 'System design', mcd: 'MCD' },
		deleteDiagram: 'Delete Diagram',
		duplicateDiagram: 'Duplicate Diagram',
		moveTabHint: 'Drag to reorder (Alt+Shift+← or →)',
		unreadable: (count: number) =>
			`${count} ${count === 1 ? 'entry' : 'entries'} of this Project could not be read (written by another version of the app?). The rest works as usual.`,
		cannotShow: 'This Project could not be shown.',
		reload: 'Reload',
		renameDiagram: 'Rename Diagram',
		renameHint: (name: string) => `${name} (click to rename)`,
		confirmDeleteDiagram: (name: string) => `Delete ${name}?`,
		diagrams: 'Diagrams',
		menu: 'Menu',
		rename: 'Rename',
		export: 'Export',
		exportProject: 'Project (JSON)',
		exportImage: { png: 'Diagram as PNG', svg: 'Diagram as SVG' },
		exportAll: 'All Diagrams (SVG, .zip)',
		includeLegend: 'Include Legend',
		transparentBackground: 'Transparent Background',
		nothingToZip: 'Nothing to export: every Diagram is empty',
		nothingToExport: 'Nothing to export: open a Diagram with something in it',
		exportFailed: 'Image export failed',
		undo: 'Undo',
		redo: 'Redo',
		share: 'Share',
		copyLink: 'Copy Link',
		linkCopied: 'Link Copied',
		status: {
			local: 'Local',
			synced: 'Synced',
			offline: 'Offline',
			full: 'Too large: changes stay on this device',
			busy: 'Sharing unavailable, the server is busy: changes stay on this device for now',
			refused: 'Sharing refused by the server: changes stay on this device'
		},
		copyFailed: 'Copy this link:',
		stopSharing: 'Stop Sharing',
		confirmStopSharing:
			'Stop sharing on this device? You keep a local copy; others keep the shared Project.',
		stopSharingFailed: 'Could not make the local copy'
	},
	menu: {
		properties: 'Properties',
		duplicate: 'Duplicate',
		copy: 'Copy',
		cut: 'Cut',
		delete: 'Delete',
		paste: 'Paste Here',
		selectAll: 'Select All'
	},
	drawer: {
		palette: 'Add',
		panel: 'Properties',
		close: 'Close'
	},
	sql: {
		title: 'SQL',
		tabs: { mld: 'MLD', sql: 'PostgreSQL' },
		tabsLabel: 'Shown as',
		expand: 'Show the MLD and SQL',
		collapse: 'Hide the MLD and SQL',
		copy: 'Copy',
		copied: 'Copied',
		copyFailed: 'Copy blocked: select the text',
		download: 'Download',
		warnings: 'warnings',
		empty: 'Add Entities to see the tables they make.'
	},
	hosting: {
		title: 'Hosting',
		unset: 'Not specified',
		clear: 'Click again to clear',
		names: ENGLISH_NAMES.hostings
	},
	provider: {
		title: 'Provider',
		unset: 'Not specified',
		from: (zone: string) => `from ${zone}`,
		zoneHint: 'Taken by the components inside that have none of their own.',
		inherited: (zone: string, provider: string) => `From Zone ${zone}: ${provider}`,
		names: ENGLISH_NAMES.providers
	},
	flow: {
		title: 'Flow',
		unset: 'Not specified',
		hint: 'The arrow goes from who initiates; the Flow says what the data does.',
		names: ENGLISH_NAMES.flows
	},
	runtime: {
		title: 'Runtime',
		unset: 'Not specified',
		hint: 'What runs it on the server, or its language for a native binary.',
		/** On a Skin that does not run on the Runtime chosen: "Runs on Node.js, Bun: choosing it clears Java". */
		skinOff: (runtimes: string[], runtime: string) =>
			`Runs on ${runtimes.join(', ')}: choosing it clears ${runtime}`,
		/** On a Runtime the Skin chosen does not run on. */
		runtimeOff: (skin: string, runtimes: string[]) =>
			`${skin} runs on ${runtimes.join(', ')}: choosing it clears ${skin}`,
		/** On a Runtime, under a Skin that takes none (an external service). */
		takesNone: (skin: string) => `${skin} takes no runtime: choosing one clears ${skin}`,
		/** A section of Skins where none runs on the Runtime chosen. */
		noneRuns: (runtime: string) => `None runs on ${runtime}.`,
		/** The Runtime section where none fits the Skin chosen: one that takes none. */
		noneFits: (skin: string) => `None fits ${skin}.`
	},
	clipboard: {
		copyFailed: 'Copy failed: the browser refused the clipboard. Nothing was removed.',
		pasteFailed: 'Paste failed: the browser refused the clipboard. Try Edit > Paste.'
	},
	connection: {
		call: 'Call',
		synchronous: 'Synchronous',
		asynchronous: ENGLISH_NAMES.asynchronous,
		asynchronousHint:
			'Asynchronous: the caller does not wait for an answer, as for an event or a message on a queue. Drawn dashed.',
		moveLabel: 'Drag along the line',
		automaticLabel: 'Place the Label Automatically',
		moveEnd: 'Drag to another point, or to another Component',
		endsTitle: 'Ends',
		ends: {
			source: (component: string) => `Leaves ${component} from`,
			target: (component: string) => `Reaches ${component} at`
		},
		automaticEnd: 'Automatic',
		anchors: {
			'top-left': 'Top, left',
			top: 'Top',
			'top-right': 'Top, right',
			'right-top': 'Right, top',
			right: 'Right',
			'right-bottom': 'Right, bottom',
			'bottom-left': 'Bottom, left',
			bottom: 'Bottom',
			'bottom-right': 'Bottom, right',
			'left-top': 'Left, top',
			left: 'Left',
			'left-bottom': 'Left, bottom'
		}
	},
	steps: {
		title: 'Steps',
		hint: 'The numbers at which a journey through the system goes over this connection: 1, or 1, 4 when it comes back. Connections with the same number happen at the same time.',
		add: (step: number) => `Add Step ${step}`,
		shift: 'Shift the Other Steps',
		shiftHint: 'When another connection has the same number: insert this one before it',
		noRoom: (last: number) =>
			`No room to shift the other steps: the last one is ${last}. Close the gaps first.`,
		closeGaps: 'Close the Gaps in Steps',
		closeGapsHint: 'Number the steps of this diagram from 1 without a gap',
		/** Read out with the connection's name. */
		read: (steps: string, count: number) => `${count > 1 ? 'steps' : 'step'} ${steps}`
	},
	/** On the button showing what a heading's section is about. */
	help: (title: string) => `Help: ${title}`,
	area: {
		title: 'Area',
		label: 'Label',
		unnamed: 'Double-click to label',
		color: 'Color',
		colors: {
			blue: 'Blue',
			teal: 'Teal',
			green: 'Green',
			yellow: 'Yellow',
			orange: 'Orange',
			red: 'Red',
			pink: 'Pink',
			purple: 'Purple'
		},
		hint: 'Drag it by its label or its border. It holds nothing, and Tidy up leaves it where it is.'
	},
	view: {
		title: 'View',
		newName: 'new_view',
		materialized: 'Materialized',
		materializedHint: 'CREATE MATERIALIZED VIEW: its rows are stored, refreshed with REFRESH',
		query: 'Query (PostgreSQL)',
		queryHint:
			'A SELECT or WITH over the tables of the MLD, named as there (snake_case). Written as CREATE VIEW after the tables.',
		columns: 'Columns',
		noColumns: 'None read yet',
		unknownColumn: (index: number) => `Column ${index} has no name: add AS name.`,
		reads: 'Reads',
		noReads: 'Nothing yet: drag from a dot of the View to an Entity, an Association or a View.',
		removeRead: (name: string) => `Stop reading ${name}`,
		problems: ENGLISH_VIEW_PROBLEMS
	},
	note: {
		title: 'Note',
		text: 'Text',
		empty: 'Double-click to write',
		color: 'Color',
		colors: {
			yellow: 'Yellow',
			pink: 'Pink',
			green: 'Green',
			blue: 'Blue',
			purple: 'Purple'
		}
	},
	choices: {
		showAll: (count: number) => `Show All (${count})`,
		showLess: 'Show Less',
		/** A section is searched by its name: "Search 25 products". */
		search: (count: number, section = 'choices') => `Search ${count} ${section.toLowerCase()}`,
		noMatch: 'Nothing matches.'
	},
	types: ENGLISH_NAMES.types,
	jobKind: {
		title: 'Kind',
		unset: 'Not specified',
		hint: 'Cron: runs on a schedule. Worker: takes messages from a queue, all the time. Batch: runs through a batch of work, then stops.',
		names: ENGLISH_NAMES.jobKinds
	},
	disk: {
		title: 'Kind',
		unset: 'Not specified',
		names: ENGLISH_NAMES.diskKinds
	},
	dataTypes: {
		label: 'Data type',
		length: 'Length',
		precision: 'Precision',
		scale: 'Scale',
		kinds: ENGLISH_NAMES.dataTypes
	},
	presence: {
		you: 'you',
		renameHint: 'click to rename',
		more: (names: string[]) => `${names.length} more: ${names.join(', ')}`
	},
	join: {
		joining: 'Opening the shared project…',
		notFound: 'This shared project does not exist.',
		notOpen:
			'Nobody has this project open right now: this server keeps nothing. Ask whoever shared it to open it, then try again.',
		busy: 'The server is busy: try again later.',
		unreachable: 'The server cannot be reached. Try again later.'
	},
	canvas: {
		tidyUp: 'Tidy up: arrange along the links',
		tidyUpFailed: 'Tidy up failed. Reload the page, then try again.',
		tidyUpOvertaken: 'Tidy up stopped: the Diagram kept changing. Try again in a moment.',
		sides: {
			palette: { hide: 'Hide the palette', show: 'Show the palette' },
			panel: { hide: 'Hide the properties', show: 'Show the properties' }
		},
		sidesShortcut: 'Cmd/Ctrl+\\ for both',
		somethingSelected: 'something is selected',
		touchGestures:
			'Tap an item, then tap the canvas to place it. One finger pans, two fingers zoom. Drag from a dot to connect; press and hold an element for its actions.',
		tapToPlace: (label: string) => `Tap the canvas to place: ${label}`,
		clickToPlace: (label: string) => `Click the canvas to place: ${label}`,
		paletteItemHint: 'Drag it onto the canvas, or click it, then the canvas',
		added: (label: string) => `${label} added`,
		connected: (from: string, to: string) => `${from} connected to ${to}`,
		movedTo: (x: number, y: number) => `Moved to ${x}, ${y}`,
		skipToDiagram: 'Skip to the Diagram',
		skipToProperties: 'Skip to the properties',
		nodeKeys:
			'Press Enter to select it, then the arrow keys to move it, Enter again for its properties, Delete to remove it, Escape to leave it.',
		edgeKeys:
			'Press Enter to select it, Enter again for its properties, Delete to remove it, Escape to leave it.',
		cancel: 'Cancel',
		gestures:
			'Drag on the background to select, Shift+click to add, Cmd/Ctrl+A for all, Escape for none, Delete to remove; Cmd/Ctrl+C, X, V copy, cut and paste, Cmd/Ctrl+D duplicates. Pan with two fingers, a right-drag or Space+drag. Hold Alt while moving to place freely. Arrow keys move the selection (Shift: further), Enter goes to its properties and Escape back.'
	},
	panel: {
		connectTo: 'Connect to',
		connect: 'Connect',
		name: 'Name',
		type: 'Type',
		label: 'Label'
	},
	system: {
		palette: 'Components',
		paletteHint:
			'Drag onto the canvas, or click, then click the canvas. Drag from a dot on a component to connect it, or use Connect to in its properties. A Zone groups what is drawn inside it: drag it by its title.',
		panelHint: 'Select a component, a connection or a zone to edit it.',
		zone: 'Zone',
		zoneHint:
			'A Zone holds the components and zones drawn wholly inside it, and moves them with it. Drag a component in or out to change that.',
		skin: 'Skin',
		role: 'Role',
		generic: 'Generic',
		skinGroups: {
			frameworks: 'Frameworks',
			products: 'Products',
			saas: 'External services',
			kinds: 'Kinds'
		},
		/** What each kind of Database is searched by. */
		databaseWords: {
			sql: ['sql', 'relational'],
			nosql: ['nosql', 'document'],
			graph: ['graph'],
			search: ['search', 'full-text'],
			vector: ['vector', 'ai', 'embeddings'],
			'time-series': ['time series', 'metrics'],
			analytics: ['analytics', 'warehouse']
		},
		connection: ENGLISH_NAMES.titles.connection
	},
	mcd: {
		palette: 'MCD',
		notation: 'Notation',
		notations: { merise: 'Merise', uml: 'UML' },
		showTypes: 'PostgreSQL Types',
		tidyDirection: 'Tidy Up',
		tidyDirections: { horizontal: 'Horizontal', vertical: 'Vertical' },
		entity: 'Entity',
		association: 'Association',
		leg: 'Leg',
		paletteHint:
			'Drag an Entity onto the canvas, or click it, then the canvas. Drag from a dot of an Entity to another Entity to create an Association, or to another dot of the same Entity for a reflexive one. Drag between an Association and an Entity to add a Leg: three Legs or more make an N-ary Association. Click a Cardinality to change it. Drag a View onto the canvas, then from one of its dots to each Entity, Association or View it reads.',
		panelHint: 'Select an Entity, an Association, a View or a Leg to edit it.',
		attributes: 'Attributes',
		identifier: 'Part of the Identifier',
		addAttribute: 'Attribute',
		removeAttribute: (attribute: string) => `Remove ${attribute}`,
		moveUp: (attribute: string) => `Move ${attribute} up`,
		moveDown: (attribute: string) => `Move ${attribute} down`,
		cardinality: (association: string, entity: string, value: string) =>
			`Cardinality of ${entity} in ${association}: ${value}. Next one`,
		/** In UML, on the end of the line it is written at. */
		multiplicity: (association: string, entity: string, value: string) =>
			`Multiplicity at the ${entity} end of ${association}: ${value}. Next one`,
		/** A field of one Attribute, after its visible label: "Optional (email)". */
		ofAttribute: (label: string, attribute: string) => `${label} (${attribute})`,
		addReflexive: 'Reflexive Association',
		optional: 'Optional',
		optionalHint: 'The column accepts NULL',
		unique: 'Unique',
		uniqueHint: 'No two rows have the same value (UNIQUE)',
		uniqueGroups: 'Unique Together',
		addUniqueGroup: 'Unique Group',
		saveUniqueGroup: 'Add',
		removeUniqueGroup: 'Remove Unique Group',
		cancel: 'Cancel',
		checkAndComment: 'Check, Comment',
		filledIn: 'filled in',
		check: 'Check (SQL)',
		checkPlaceholder: 'price >= 0',
		comment: 'Comment',
		commentPlaceholder: 'Written in the SQL (COMMENT ON)',
		foreignKeyTo: (entity: string) => `Name of the foreign key to ${entity}`,
		problems: ENGLISH_PROBLEMS,
		foreignKeyOf: (entity: string) => `Name of the foreign key of ${entity}`,
		foreignKeyPlaceholder: 'Generated',
		legs: 'Legs',
		relative: (entity: string) =>
			`Relative identifier (R): ${entity} is identified within the other`,
		inheritance: 'Inheritance',
		inheritsFrom: 'Inherits from',
		noParent: 'None',
		inheritanceHint:
			'The children share the parent’s Attributes and Identifier. Choose a child’s parent in its panel.',
		children: 'Children',
		constraint: 'Constraint',
		constraints: {
			none: 'None',
			X: 'X: at most one child',
			T: 'T: at least one child',
			XT: 'XT: exactly one child'
		},
		translation: 'In the MLD',
		translations: {
			reference: 'By reference: child tables reference the parent’s',
			down: 'Push down: no parent table',
			up: 'Push up: one parent table with a type column'
		},
		cif: 'CIF',
		addCif: 'CIF',
		cifHint:
			'The Entities on the determinant Legs fix the one on the determined Leg: the MLD leaves it out of the key.',
		cifRoles: { determinant: 'Determinant', determined: 'Determined', none: 'Not involved' },
		multiplicities: 'Multiplicities',
		end: 'end'
	}
};
