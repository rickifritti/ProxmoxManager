/** A part of the text of a release. Never HTML, so nothing in it can do harm. */
export type NoteBlock = { kind: 'title' | 'text' | 'item'; parts: { text: string; style?: 'bold' | 'code' }[] };

function parts(line: string): NoteBlock['parts'] {
	// Links lose their address: only the text matters here.
	const plain = line.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
	return plain
		.split(/(\*\*[^*]+\*\*|`[^`]+`)/)
		.filter(Boolean)
		.map((text) => (/^\*\*.+\*\*$/.test(text) ? { text: text.slice(2, -2), style: 'bold' } : /^`.+`$/.test(text) ? { text: text.slice(1, -1), style: 'code' } : { text }));
}

/** Reads the small part of Markdown that CHANGELOG.md uses. */
export function parseNotes(markdown: string): NoteBlock[] {
	return markdown
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			const [, mark = '', rest = ''] = /^(#+|[-*])\s+(.*)$/.exec(line) ?? [undefined, '', line];
			return { kind: mark.startsWith('#') ? 'title' : mark ? 'item' : 'text', parts: parts(rest) };
		});
}
