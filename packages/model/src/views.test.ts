import { describe, expect, it } from 'vitest';
import { estimatedSize, layoutDiagram } from './layout.ts';
import { ENGLISH_NAMES } from './names.ts';
import { mcdSvg } from './svg/mcd.ts';
import { pasteable, ProjectDocument, type ViewNode } from './project.ts';
import { deriveMld } from './sql/mld.ts';
import { mldText, postgresScript } from './sql/postgres.ts';
import { viewColumns, viewSqlProblem, ViewSqlError } from './sql/views.ts';

function setup() {
	const project = new ProjectDocument();
	project.rename('Shop');
	const d = project.addDiagram('mcd', 'Data');
	const view = (id: string) => project.nodes(d).find((n) => n.id === id) as ViewNode;
	const reads = () =>
		project
			.edges(d)
			.filter((e) => e.type === 'reads')
			.map((e) => [e.source, e.target]);
	const mld = () => deriveMld(project.nodes(d), project.edges(d));
	return { project, d, view, reads, mld };
}

describe('the query of a View', () => {
	it.each([
		['', 'empty'],
		['   ', 'empty'],
		[`SELECT ${'x'.repeat(4000)}`, 'tooLong'],
		['DELETE FROM customer', 'start'],
		['(SELECT 1)', 'start'],
		['selection', 'start'],
		['SELECT 1;', 'separator'],
		['SELECT 1; DROP TABLE customer', 'separator'],
		['SELECT 1 -- hi', 'sqlComment'],
		['SELECT 1 /* hi */', 'sqlComment'],
		['SELECT $$x$$', 'symbol'],
		['SELECT \\x', 'symbol'],
		["SELECT E'x'", 'escapeString'],
		["SELECT 'it\\'s'", 'backslashQuote'],
		["SELECT 'open", 'openQuote'],
		['SELECT "open', 'openQuote'],
		['SELECT (1', 'parentheses'],
		['SELECT 1)', 'parentheses'],
		['SELECT 1\u0000', 'control']
	])('refuses %j: %s', (sql, problem) => {
		expect(viewSqlProblem(sql)).toBe(problem);
	});

	it.each([
		'SELECT 1',
		'select *\nfrom customer\twhere id > 0',
		"WITH t AS (SELECT 1) SELECT * FROM t WHERE x = ';--$'",
		'SELECT "a;b" FROM "my table"',
		"SELECT 'it''s', 'two\nlines'"
	])('accepts %j', (sql) => {
		expect(viewSqlProblem(sql)).toBeNull();
	});
});

describe('the columns of a View', () => {
	it.each([
		['SELECT id, name FROM customer', ['id', 'name']],
		['SELECT c.id, c.name AS customer_name FROM customer c', ['id', 'customer_name']],
		['SELECT price total, count(*) n FROM x', ['total', 'n']],
		['SELECT *, c.* FROM customer c', ['*', 'c.*']],
		['SELECT count(*), sum(p.price * q) FROM x', ['count', 'sum']],
		["SELECT a + b, 1, 'x', (SELECT 1) FROM x", ['?', '?', '?', '?']],
		["SELECT x::int, '1'::integer FROM y", ['x', 'integer']],
		[
			'SELECT CASE WHEN a THEN 1 END, CASE WHEN a THEN 1 END AS s, CASE WHEN a THEN 1 END t',
			['case', 's', 't']
		],
		['SELECT DISTINCT ON (a) a, b FROM x', ['a', 'b']],
		['SELECT DISTINCT a FROM x', ['a']],
		['SELECT a AS "Total, all", b "Other" FROM x', ['Total, all', 'Other']],
		["SELECT concat(a, ', ', b) AS label FROM x", ['label']],
		['SELECT x IS NULL, a AND b FROM y', ['?', '?']],
		['SELECT rank() OVER (ORDER BY a) FROM y', ['rank']],
		['SELECT ID, Name FROM y', ['id', 'name']],
		['WITH t AS (SELECT a, b FROM x) SELECT a FROM t', ['a']],
		['WITH t (a) AS (SELECT 1), u AS (SELECT 2) SELECT t.a, u.* FROM t, u', ['a', 'u.*']],
		['SELECT 1 AS one', ['one']],
		['SELECT a FROM x UNION SELECT b FROM y', ['a']],
		['SELECT FROM x', []],
		['SELECT a, FROM x', ['a', '?']],
		['DELETE FROM x', []],
		['SELECT current_date, ARRAY[1, 2], now() FROM x', ['current_date', 'array', 'now']],
		[
			'SELECT price::double precision, ts AT TIME ZONE tz, a::character varying v FROM x',
			['price', 'timezone', 'v']
		]
	])('reads %j', (sql, columns) => {
		expect(viewColumns(sql)).toEqual(columns);
	});
});

describe('Views in the Project document', () => {
	it('adds one on an MCD only and changes its query, materialized and Comment', () => {
		const { project, d, view } = setup();
		const id = project.addView(d, 1.4, 2.6, ' order_summary ', ' SELECT 1 AS one \r\n ');
		expect(view(id)).toEqual({
			id,
			type: 'view',
			x: 1,
			y: 3,
			name: 'order_summary',
			sql: 'SELECT 1 AS one'
		});
		project.setViewSql(d, id, 'SELECT 2   \r\nFROM x');
		expect(view(id).sql).toBe('SELECT 2\nFROM x');
		expect(() => project.setViewSql(d, id, 'SELECT 1; DROP TABLE x')).toThrow(ViewSqlError);
		try {
			project.setViewSql(d, id, 'DELETE FROM x');
		} catch (error) {
			expect((error as ViewSqlError).problem).toBe('start');
		}
		expect(view(id).sql).toBe('SELECT 2\nFROM x');
		project.setViewMaterialized(d, id, true);
		expect(view(id).materialized).toBe(true);
		project.setViewMaterialized(d, id, false);
		expect(view(id)).not.toHaveProperty('materialized');
		project.setComment(d, id, ' Sales ');
		expect(view(id).comment).toBe('Sales');
		project.renameNode(d, id, 'sales');
		expect(view(id).name).toBe('sales');
		expect(() => project.addView(d, 0, 0, 'v', 'UPDATE x SET a = 1')).toThrow(ViewSqlError);

		const system = project.addDiagram('system');
		expect(() => project.addView(system, 0, 0)).toThrow('A View goes on an MCD');
	});

	it('links what a View reads, once, never itself, nor what makes no table', () => {
		const { project, d, reads } = setup();
		const customer = project.addEntity(d, 0, 0, 'Customer');
		const order = project.addEntity(d, 0, 0, 'Order');
		const places = project.addAssociation(d, customer, order, 'places');
		const view = project.addView(d, 0, 0, 'a');
		const other = project.addView(d, 0, 0, 'b');
		const note = project.addNote(d, 0, 0, 'hi');
		const first = project.addRead(d, view, customer);
		expect(project.addRead(d, view, customer)).toBe(first);
		expect(project.addRead(d, view, places)).not.toBeNull();
		expect(project.addRead(d, view, other)).not.toBeNull();
		expect(project.addRead(d, view, view)).toBeNull();
		expect(project.addRead(d, view, note)).toBeNull();
		expect(project.addRead(d, customer, order)).toBeNull();
		expect(reads()).toEqual([
			[view, customer],
			[view, places],
			[view, other]
		]);

		project.setReads(d, view, [order, other, order]);
		expect(reads()).toEqual([
			[view, other],
			[view, order]
		]);
		expect(() => project.setReads(d, view, [note])).toThrow();
		expect(() => project.setReads(d, customer, [order])).toThrow('Only a View reads');
		expect(reads()).toHaveLength(2);

		// Deleting what it reads removes the link; the View stays.
		project.deleteElements(d, [order], []);
		expect(reads()).toEqual([[view, other]]);
		project.deleteElements(d, [view], []);
		expect(reads()).toEqual([]);
		expect(project.nodes(d).some((n) => n.id === other)).toBe(true);
	});

	it('is kept by a file, a paste and a duplicate; a paste drops links to what it leaves', () => {
		const { project, d, view } = setup();
		const customer = project.addEntity(d, 0, 0, 'Customer');
		const id = project.addView(d, 10, 20, 'v', 'SELECT id FROM customer');
		project.setViewMaterialized(d, id, true);
		project.setComment(d, id, 'All');
		project.addRead(d, id, customer);

		const copy = ProjectDocument.fromFile(JSON.parse(JSON.stringify(project.toFile())));
		const [copied] = copy.diagrams();
		expect(copy.nodes(copied.id).find((n) => n.type === 'view')).toEqual(view(id));
		expect(copy.edges(copied.id).filter((e) => e.type === 'reads')).toHaveLength(1);

		const duplicate = project.duplicateDiagram(d);
		expect(project.edges(duplicate).filter((e) => e.type === 'reads')).toHaveLength(1);

		const alone = pasteable({ nodes: [view(id)], edges: project.edges(d) }, 'mcd');
		expect(alone.nodes).toHaveLength(1);
		expect(alone.edges).toEqual([]);
		expect(pasteable({ nodes: [view(id)], edges: [] }, 'system').nodes).toEqual([]);
	});

	it('reads what a file or a peer wrote as the app writes it', () => {
		const { project, d, view } = setup();
		const id = project.addView(d, 0, 0, 'v');
		const entity = project.addEntity(d, 0, 0, 'E');
		const raw = (project.doc.getMap('diagrams').get(d) as never as Map<string, never>).get(
			'nodes'
		) as never as { get(id: string): { set(k: string, v: unknown): void } };
		const stored = raw.get(id);
		stored.set('materialized', 'yes');
		stored.set('comment', 42);
		stored.set('sql', 'DROP TABLE x');
		expect(view(id)).toEqual({ id, type: 'view', x: 0, y: 0, name: 'v', sql: 'DROP TABLE x' });
		stored.set('sql', 7);
		expect(project.nodes(d).map((n) => n.id)).toEqual([entity]);
		expect(project.unreadable(d)).toBe(1);

		const file = {
			format: 'simple-modelisation',
			version: 1,
			name: 'x',
			diagrams: [
				{
					id: 's',
					kind: 'system',
					name: 'S',
					createdAt: 0,
					nodes: [{ id: 'v', type: 'view', x: 0, y: 0, name: 'v', sql: 'SELECT 1' }],
					edges: []
				}
			]
		};
		expect(() => ProjectDocument.fromFile(file)).toThrow('Malformed element');
	});
});

describe('Views in the MLD and the script', () => {
	function shop() {
		const s = setup();
		const { project, d } = s;
		const customer = project.addEntity(d, 0, 0, 'Customer');
		const order = project.addEntity(d, 0, 0, 'Order');
		const product = project.addEntity(d, 0, 0, 'Product');
		project.addAssociation(d, customer, order, 'places');
		const [legA, legB] = project.edges(d).filter((e) => e.type === 'leg');
		project.setCardinality(d, legB.id, '1,1');
		void legA;
		const contains = project.addAssociation(d, order, product, 'contains');
		return { ...s, customer, order, product, contains };
	}

	it('writes Views after the tables, in the order they read each other', () => {
		const { project, d, customer, order, contains, mld } = shop();
		const monthly = project.addView(
			d,
			0,
			0,
			'Monthly sales',
			"SELECT date_trunc('month', ordered_at) AS month\nFROM order_summary"
		);
		const summary = project.addView(
			d,
			0,
			0,
			'order_summary',
			'SELECT o.id FROM "order" o JOIN customer c USING (id) JOIN contains USING (id)'
		);
		project.setReads(d, monthly, [summary]);
		project.setReads(d, summary, [customer, order, contains]);
		project.setViewMaterialized(d, monthly, true);
		project.setComment(d, monthly, "It's monthly");

		const result = mld();
		expect(result.warnings).toEqual([]);
		expect(result.views.map((v) => [v.name, v.reads])).toEqual([
			['order_summary', ['customer', 'order', 'contains']],
			['monthly_sales', ['order_summary']]
		]);
		expect(mldText(result)).toContain(
			'order_summary = (customer, order, contains);\nmonthly_sales = (order_summary);'
		);
		const script = postgresScript(result, 'Shop');
		expect(script).toContain(
			'CREATE VIEW order_summary AS\nSELECT o.id FROM "order" o JOIN customer c USING (id) JOIN contains USING (id);\n\n' +
				"CREATE MATERIALIZED VIEW monthly_sales AS\nSELECT date_trunc('month', ordered_at) AS month\nFROM order_summary;\n" +
				"COMMENT ON MATERIALIZED VIEW monthly_sales IS 'It''s monthly';\n"
		);
		expect(script.indexOf('CREATE VIEW')).toBeGreaterThan(script.lastIndexOf('CREATE TABLE'));
	});

	it('warns about links and names that disagree', () => {
		const { project, d, customer, product, mld } = shop();
		const v = project.addView(d, 0, 0, 'v', 'SELECT * FROM "order" WHERE note = \'customer\'');
		project.addRead(d, v, customer);
		project.addRead(d, v, product);
		const result = mld();
		expect(result.warnings).toEqual([
			'View "v" reads customer, which its query does not name.',
			'View "v" reads product, which its query does not name.',
			'View "v" names order, which it is not linked to.'
		]);
		expect(result.views).toHaveLength(1);
	});

	it('takes an unquoted key word for a key word, not a table', () => {
		const { project, d, customer, mld } = shop();
		const v = project.addView(d, 0, 0, 'v', 'SELECT id FROM customer ORDER BY id');
		project.addRead(d, v, customer);
		expect(mld().warnings).toEqual([]);
		const empty = project.addView(d, 0, 0, 'w', 'SELECT now() AS t');
		void empty;
		expect(mldText(mld())).toContain('w = (—);');
	});

	it('leaves out, with a warning, what the script cannot create', () => {
		const { project, d, customer, order, mld } = shop();
		const places = project.nodes(d).find((n) => n.name === 'places')!.id;
		const taken = project.addView(d, 0, 0, 'Customer', 'SELECT 1');
		const twinA = project.addView(d, 0, 0, 'twin', 'SELECT 1');
		const twinB = project.addView(d, 0, 0, 'Twin', 'SELECT 1');
		const noTable = project.addView(d, 0, 0, 'no_table', 'SELECT * FROM places');
		project.addRead(d, noTable, places);
		const reader = project.addView(d, 0, 0, 'reader', 'SELECT * FROM no_table');
		project.addRead(d, reader, noTable);
		const a = project.addView(d, 0, 0, 'a', 'SELECT * FROM b');
		const b = project.addView(d, 0, 0, 'b', 'SELECT * FROM a');
		project.addRead(d, a, b);
		project.addRead(d, b, a);
		void [taken, twinA, twinB, customer, order];
		const result = mld();
		expect(result.views).toEqual([]);
		expect(result.warnings).toEqual([
			'View "Customer" is left out: a table is named customer.',
			'View "twin" is left out: two Views are named twin.',
			'View "Twin" is left out: two Views are named twin.',
			'View "no_table" is left out: it reads Association "places", which makes no table.',
			'View "reader" is left out: it reads no_table, which is left out.',
			'Views a, b are left out: they read each other in a cycle.'
		]);
	});

	it('leaves out a query a file or a peer wrote that the scan refuses', () => {
		const { project, d, mld } = shop();
		const id = project.addView(d, 0, 0, 'v');
		const nodes = project
			.nodes(d)
			.map((n) => (n.id === id ? { ...n, sql: 'SELECT 1; DROP TABLE x' } : n));
		const result = deriveMld(nodes, project.edges(d));
		expect(result.views).toEqual([]);
		expect(result.warnings).toEqual([
			'View "v" is left out: A View’s query cannot hold ";" outside quotes: it would end the view.'
		]);
		expect(mld().views).toHaveLength(1);
	});

	it('reads the table an Inheritance leaves', () => {
		const { project, d, customer, mld } = shop();
		const person = project.addEntity(d, 0, 0, 'Person');
		project.setParent(d, customer, person);
		const inheritance = project.nodes(d).find((n) => n.type === 'inheritance')!.id;
		project.setInheritanceTranslation(d, inheritance, 'up');
		const v = project.addView(d, 0, 0, 'v', 'SELECT * FROM person');
		project.addRead(d, v, customer);
		expect(mld().views[0].reads).toEqual(['person']);
		project.setInheritanceTranslation(d, inheritance, 'down');
		project.setReads(d, v, [person]);
		expect(mld().warnings).toContain(
			'View "v" is left out: it reads Entity "Person", which makes no table.'
		);
	});
});

describe('Views drawn and tidied', () => {
	function drawn() {
		const s = setup();
		const { project, d } = s;
		const customer = project.addEntity(d, 0, 0, 'Customer');
		const v = project.addView(d, 300, 300, 'a<b', 'SELECT id, count(*) AS n, a + b FROM customer');
		project.addRead(d, v, customer);
		const svg = (notation: 'merise' | 'uml') =>
			mcdSvg(project.nodes(d), project.edges(d), { notation, names: ENGLISH_NAMES });
		return { ...s, customer, v, svg };
	}

	it('draws a View, its columns and its read links in both Notations', () => {
		const { project, d, v, svg } = drawn();
		const merise = svg('merise');
		expect(merise).toContain('>VIEW</text>');
		expect(merise).toContain('a&lt;b');
		expect(merise).toContain('font-style="italic" fill="#000" dy="0.35em">n</text>');
		expect(merise).toContain('fill="#b45309" dy="0.35em">?</text>');
		expect(merise).toContain('marker-end="url(#reads-arrow)"');
		expect(merise.match(/id="reads-arrow"/g)).toHaveLength(1);
		const uml = svg('uml');
		expect(uml).toContain('«view»');
		expect(uml).toContain('marker-end="url(#reads-arrow)"');
		project.setViewMaterialized(d, v, true);
		expect(svg('merise')).toContain('>MATERIALIZED VIEW</text>');
		expect(svg('uml')).toContain('«materialized view»');
	});

	it('sizes a View from its columns, taller in UML', () => {
		const { project, v } = drawn();
		const node = project.nodes(project.diagrams()[0].id).find((n) => n.id === v)!;
		expect(estimatedSize(node, 'merise')).toEqual({ width: 140, height: 36 + 3 * 18 });
		expect(estimatedSize(node, 'uml').height).toBe(36 + 3 * 18 + 16);
	});

	it('places a View after what it reads in a Tidy up', async () => {
		const { project, d, customer, v } = drawn();
		const { positions, routes } = await layoutDiagram(
			project.nodes(d),
			project.edges(d),
			(n) => estimatedSize(n),
			'mcd'
		);
		expect(positions.get(v)!.x).toBeGreaterThan(positions.get(customer)!.x);
		expect(routes.has(project.edges(d).find((e) => e.type === 'reads')!.id)).toBe(true);
	});
});
