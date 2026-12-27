/**
 * The characters a TrueType font has, as code points, from its `cmap` table:
 * Unicode subtables of format 4 and 12, which every current font has one of.
 */
export function fontCharacters(font: Buffer): Set<number> {
	const characters = new Set<number>();
	const tables = font.readUInt16BE(4);
	for (let i = 0; i < tables; i++) {
		const record = 12 + i * 16;
		if (font.toString('latin1', record, record + 4) !== 'cmap') continue;
		const cmap = font.readUInt32BE(record + 8);
		for (let j = 0; j < font.readUInt16BE(cmap + 2); j++) {
			const subtable = cmap + font.readUInt32BE(cmap + 4 + j * 8 + 4);
			const format = font.readUInt16BE(subtable);
			if (format === 4) readFormat4(font, subtable, characters);
			if (format === 12) readFormat12(font, subtable, characters);
		}
	}
	return characters;
}

/** Segments of the first 65,536 code points. */
function readFormat4(font: Buffer, at: number, characters: Set<number>) {
	const size = font.readUInt16BE(at + 6);
	const ends = at + 14;
	const starts = ends + size + 2;
	const deltas = starts + size;
	const offsets = deltas + size;
	for (let i = 0; i < size; i += 2) {
		const start = font.readUInt16BE(starts + i);
		const end = font.readUInt16BE(ends + i);
		const delta = font.readUInt16BE(deltas + i);
		const offset = font.readUInt16BE(offsets + i);
		for (let code = start; code <= end && code < 0xffff; code++) {
			// Glyph 0 is the box drawn for a missing character.
			const listed = offset
				? font.readUInt16BE(offsets + i + offset + (code - start) * 2)
				: undefined;
			const glyph = listed === 0 ? 0 : ((listed ?? code) + delta) & 0xffff;
			if (glyph) characters.add(code);
		}
	}
}

/** Groups of consecutive code points and glyphs. */
function readFormat12(font: Buffer, at: number, characters: Set<number>) {
	const groups = font.readUInt32BE(at + 12);
	for (let i = 0; i < groups; i++) {
		const group = at + 16 + i * 12;
		const start = font.readUInt32BE(group);
		const end = font.readUInt32BE(group + 4);
		const glyph = font.readUInt32BE(group + 8);
		for (let code = start; code <= end; code++) {
			if (glyph + code - start) characters.add(code);
		}
	}
}
