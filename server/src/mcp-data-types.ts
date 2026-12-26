import {
	dataType,
	isDataType,
	type DataType,
	type DataTypeKind
} from '@simple-modelisation/model/data-types.ts';
import { ToolError } from './mcp-error.ts';

/** The Data types as agents write and read them. */
export const DATA_TYPES_TEXT =
	'integer, bigint, decimal(p,s), text, text(n), boolean, date, datetime, uuid, json (JSONB), blob (BYTEA) or serial (auto-increment)';

/** Names other languages and databases give to the same Data types. */
const ALIASES: Record<string, DataTypeKind> = {
	int: 'integer',
	int4: 'integer',
	int8: 'bigint',
	bool: 'boolean',
	string: 'text',
	numeric: 'decimal',
	timestamp: 'datetime',
	jsonb: 'json',
	bytea: 'blob',
	binary: 'blob',
	'auto-increment': 'serial',
	autoincrement: 'serial'
};

/** `decimal(10,2)`, `text(120)`, `serial`… into a Data type. */
export function parseDataType(text: string): DataType {
	const match = /^\s*([a-z][a-z0-9-]*)\s*(?:\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\))?\s*$/i.exec(text);
	const word = match?.[1].toLowerCase() ?? '';
	const kind = Object.hasOwn(ALIASES, word) ? ALIASES[word] : word;
	const sizes = [match?.[2], match?.[3]].filter((size) => size !== undefined).map(Number);
	const type: unknown =
		kind === 'decimal' && sizes.length > 0
			? // As in SQL, decimal(p) has no fractional digits.
				{ kind, precision: sizes[0], scale: sizes[1] ?? 0 }
			: (kind === 'varchar' || kind === 'text') && sizes.length === 1
				? { kind: 'varchar', length: sizes[0] }
				: // A size where there is none to give is refused, not forgotten.
					sizes.length === 0 && dataType(kind as DataTypeKind);
	if (!isDataType(type)) {
		throw new ToolError(`Unknown Data type "${text}". Use ${DATA_TYPES_TEXT}.`);
	}
	return type;
}

/** A Data type as `parseDataType` reads it. */
export function dataTypeText(type: DataType): string {
	if (type.kind === 'decimal') return `decimal(${type.precision},${type.scale})`;
	if (type.kind === 'varchar') return `text(${type.length})`;
	return type.kind;
}
