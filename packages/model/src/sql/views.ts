import { closingQuote } from './constraints.ts';
import { isReserved } from './postgres.ts';

/** The longest query of a View. */
export const MAX_VIEW_SQL = 4000;

/** Why a View's query is refused, in English (the app has its own strings). */
export const ENGLISH_VIEW_PROBLEMS = {
	empty: 'A View needs a query.',
	tooLong: `A View's query takes ${MAX_VIEW_SQL} characters at most.`,
	start: 'A View starts with SELECT or WITH.',
	control: 'A View’s query holds no control character other than line breaks and tabs.',
	escapeString: "A View’s query cannot hold an escape string (E'...').",
	openQuote: 'A View’s query needs its quotes closed.',
	backslashQuote: 'A View’s query cannot hold a backslash before a quote.',
	parentheses: 'A View’s query needs its parentheses balanced.',
	separator: 'A View’s query cannot hold ";" outside quotes: it would end the view.',
	symbol: 'A View’s query cannot hold "$" or a backslash outside quotes.',
	sqlComment: 'A View’s query cannot hold an SQL comment.'
};
export type ViewSqlProblem = keyof typeof ENGLISH_VIEW_PROBLEMS;

/** A query the Project document refuses for a View, and why. */
export class ViewSqlError extends Error {
	readonly problem: ViewSqlProblem;
	constructor(problem: ViewSqlProblem) {
		super(ENGLISH_VIEW_PROBLEMS[problem]);
		this.problem = problem;
	}
}

/** A View's query as stored: `\n` line breaks, no trailing spaces on lines, trimmed. */
export const cleanViewSql = (text: string) =>
	text
		.replace(/\r\n?|[\u0085\u2028\u2029]/g, '\n')
		.replace(/[ \t]+\n/g, '\n')
		.trim();

/**
 * Why a View's query is refused, or null (ADR 0012): it must start with SELECT
 * or WITH and must not be able to leave the `CREATE VIEW ... AS ...;` the script
 * writes it in. Scanned, not parsed: a wrong one fails in the database.
 */
export function viewSqlProblem(text: string): ViewSqlProblem | null {
	if (!text.trim()) return 'empty';
	if (text.length > MAX_VIEW_SQL) return 'tooLong';
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u0008\u000b-\u001f\u007f\u0085\u2028\u2029]/.test(text)) return 'control';
	if (!/^\s*(select|with)(?![\p{L}\p{N}_$])/iu.test(text)) return 'start';
	let depth = 0;
	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (char === "'" || char === '"') {
			if (char === "'" && /(^|[^a-z0-9_])e$/i.test(text.slice(0, i))) return 'escapeString';
			const end = closingQuote(text, i);
			if (end === -1) return 'openQuote';
			if (char === "'" && text.slice(i, end + 1).includes("\\'")) return 'backslashQuote';
			i = end;
		} else if (char === '(') depth++;
		else if (char === ')') {
			if (--depth < 0) return 'parentheses';
		} else if (char === ';') return 'separator';
		else if (char === '$' || char === '\\') return 'symbol';
		else if (text.startsWith('--', i) || text.startsWith('/*', i)) return 'sqlComment';
	}
	return depth === 0 ? null : 'parentheses';
}

type Token =
	| { kind: 'word'; text: string; quoted: boolean }
	| { kind: 'literal' }
	| { kind: 'punct'; text: string }
	| { kind: 'group'; tokens: Token[] };

/**
 * The query's tokens, parentheses and brackets as nested groups: unquoted words lowercased
 * as PostgreSQL folds them, string literals and numbers as mere literals. Any
 * text gives tokens: an unclosed quote or parenthesis runs to the end.
 */
function tokenize(text: string): Token[] {
	const root: Token[] = [];
	const stack: Token[][] = [root];
	const push = (token: Token) => stack[stack.length - 1].push(token);
	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (/\s/.test(char)) continue;
		if (char === "'" || char === '"') {
			const end = closingQuote(text, i);
			const close = end === -1 ? text.length : end;
			if (char === '"') {
				push({ kind: 'word', text: text.slice(i + 1, close).replaceAll('""', '"'), quoted: true });
			} else push({ kind: 'literal' });
			i = close;
		} else if (char === '(' || char === '[') {
			// Brackets too, so that a comma in ARRAY[...] or a[1:2] does not split a list.
			const group: Token[] = [];
			push({ kind: 'group', tokens: group });
			stack.push(group);
		} else if (char === ')' || char === ']') {
			if (stack.length > 1) stack.pop();
		} else if (/[\p{L}_]/u.test(char)) {
			const word = /^[\p{L}\p{N}_$]+/u.exec(text.slice(i))![0];
			push({ kind: 'word', text: word.toLowerCase(), quoted: false });
			i += word.length - 1;
		} else if (/\d/.test(char)) {
			i += /^[\d.]+(e[+-]?\d+)?/i.exec(text.slice(i))![0].length - 1;
			push({ kind: 'literal' });
		} else if (text.startsWith('::', i)) {
			push({ kind: 'punct', text: '::' });
			i++;
		} else push({ kind: 'punct', text: char });
	}
	return root;
}

const isWord = (token: Token | undefined, text?: string): boolean =>
	token?.kind === 'word' && !token.quoted && (text === undefined || token.text === text);

/** A name that can stand as an alias: quoted, or a word PostgreSQL does not reserve. */
const isName = (token: Token | undefined): token is Token & { kind: 'word' } =>
	token?.kind === 'word' && (token.quoted || !isReserved(token.text));

// Where a SELECT list ends, at its own level.
const LIST_END = new Set([
	'from',
	'where',
	'group',
	'having',
	'window',
	'order',
	'limit',
	'offset',
	'fetch',
	'for',
	'into',
	'union',
	'intersect',
	'except'
]);

/**
 * The columns of a View, read from its main SELECT list as PostgreSQL names
 * them, as far as a scan can tell (ADR 0012): an alias, a column's own name, a
 * function's name; `*` and `t.*` as written; `?` for what PostgreSQL would call
 * `?column?`, and for what the scan cannot read. Never trusted.
 */
export function viewColumns(sql: string): string[] {
	const tokens = tokenize(sql);
	// The first SELECT at the top level: a WITH's queries are in parentheses.
	let i = tokens.findIndex((t) => isWord(t, 'select'));
	if (i === -1) return [];
	i++;
	if (isWord(tokens[i], 'all')) i++;
	else if (isWord(tokens[i], 'distinct')) {
		i++;
		if (isWord(tokens[i], 'on') && tokens[i + 1]?.kind === 'group') i += 2;
	}
	const items: Token[][] = [[]];
	for (; i < tokens.length; i++) {
		const token = tokens[i];
		if (token.kind === 'word' && !token.quoted && LIST_END.has(token.text)) break;
		if (token.kind === 'punct' && token.text === ',') items.push([]);
		else items[items.length - 1].push(token);
	}
	if (items.length === 1 && items[0].length === 0) return [];
	return items.map(columnName);
}

// The last words of types written in two (`double precision`, `character varying`,
// `timestamp with time zone`): after `::`, they are no alias.
const TYPE_ENDS = new Set(['precision', 'varying', 'zone']);

/** Where `AT TIME ZONE` starts in a list item, or -1. */
const atTimeZone = (item: Token[]) =>
	item.findIndex(
		(t, i) => isWord(t, 'at') && isWord(item[i + 1], 'time') && isWord(item[i + 2], 'zone')
	);

function columnName(item: Token[]): string {
	const last = item.at(-1);
	const before = item.at(-2);
	if (item.length >= 2 && isWord(before, 'as') && last?.kind === 'word') return last.text;
	const cast = item.some((t) => t.kind === 'punct' && t.text === '::');
	const zone = atTimeZone(item);
	// `ts AT TIME ZONE tz`: PostgreSQL names it timezone.
	if (zone > 0 && zone + 4 >= item.length) return 'timezone';
	// An alias without AS: a name after an expression that is not an operator or a key word.
	if (
		item.length >= 2 &&
		!(cast && isWord(last) && TYPE_ENDS.has((last as { text: string }).text)) &&
		isName(last) &&
		before !== undefined &&
		!(before.kind === 'punct') &&
		!(before.kind === 'word' && !before.quoted && isReserved(before.text) && before.text !== 'end')
	) {
		return last.text;
	}
	return expressionName(item);
}

// Reserved words PostgreSQL names a column after: SQL value functions.
const VALUE_FUNCTIONS = new Set([
	'current_date',
	'current_time',
	'current_timestamp',
	'current_user',
	'current_role',
	'current_catalog',
	'current_schema',
	'session_user',
	'localtime',
	'localtimestamp'
]);

/** What PostgreSQL names an expression without an alias, `?` when it would not. */
function expressionName(tokens: Token[]): string {
	if (tokens.length === 0) return '?';
	const first = tokens[0];
	if (tokens.length === 1 && first.kind === 'word' && VALUE_FUNCTIONS.has(first.text)) {
		return first.text;
	}
	if (isWord(first, 'array') && tokens[1]?.kind === 'group') {
		return 'array';
	}
	const cast = tokens.findIndex((t) => t.kind === 'punct' && t.text === '::');
	if (cast > 0) {
		const name = expressionName(tokens.slice(0, cast));
		const type = tokens[cast + 1];
		return name !== '?' ? name : type?.kind === 'word' ? type.text : '?';
	}
	if (isWord(tokens[0], 'case') && isWord(tokens.at(-1), 'end')) return 'case';
	if (tokens.length === 1 && tokens[0].kind === 'group') {
		const inner = tokens[0].tokens;
		return isWord(inner[0], 'select') ? '?' : expressionName(inner);
	}
	// A name, qualified or not, maybe ending in `*` or called.
	let i = 0;
	let name: string | undefined;
	if (tokens[0].kind === 'punct' && tokens[0].text === '*') return tokens.length === 1 ? '*' : '?';
	while (i < tokens.length) {
		const token = tokens[i];
		if (token.kind !== 'word') return '?';
		name = token.text;
		const next = tokens[i + 1];
		if (next?.kind === 'punct' && next.text === '.') {
			const after = tokens[i + 2];
			if (after?.kind === 'punct' && after.text === '*' && i + 3 === tokens.length) {
				return `${tokens
					.slice(0, i + 1)
					.filter((t) => t.kind === 'word')
					.map((t) => (t as { text: string }).text)
					.join('.')}.*`;
			}
			i += 2;
			continue;
		}
		// A function call, maybe with FILTER (...) or OVER (...) / OVER name after it.
		if (next?.kind === 'group') {
			const rest = tokens.slice(i + 2);
			const trailing =
				rest.length === 0 ||
				((isWord(rest[0], 'filter') || isWord(rest[0], 'over')) &&
					rest.length === 2 &&
					(rest[1].kind === 'group' || rest[1].kind === 'word'));
			return trailing && !isReserved(name) ? name : '?';
		}
		if (i + 1 !== tokens.length) return '?';
		i++;
	}
	if (name === undefined) return '?';
	return isWord(tokens.at(-1)) && isReserved(name) ? '?' : name;
}

/**
 * The names a View's query uses, outside its string literals: unquoted words
 * lowercased, quoted identifiers as written. An unquoted reserved word is a key
 * word (`ORDER BY`), never a table: a table named `order` is quoted to be read.
 * Columns are among them: only names matching a table or View of the MCD mean
 * anything.
 */
export function namesInQuery(sql: string): Set<string> {
	const names = new Set<string>();
	const walk = (tokens: Token[]) => {
		for (const token of tokens) {
			if (token.kind === 'word' && (token.quoted || !isReserved(token.text))) {
				names.add(token.text);
			} else if (token.kind === 'group') walk(token.tokens);
		}
	};
	walk(tokenize(sql));
	return names;
}
