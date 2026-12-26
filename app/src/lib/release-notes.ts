import { FALLBACK, languages, type Language } from './i18n/index.ts';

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

/**
 * From v1.1.0 on, the text has one part per language, each below a heading such
 * as "### English". Older texts are only in German and come back whole.
 */
export function notesFor(markdown: string, language: Language): string {
	// Every heading of this level starts a language, also one that this version does not know yet.
	const parts = markdown.split(/^###[ \t]+/m).slice(1).map((part) => {
		const [name = '', ...lines] = part.split('\n');
		return { name: name.trim(), text: lines.join('\n').trim() };
	});
	const find = (id: Language) => parts.find(({ name }) => name === languages[id].name)?.text;
	return find(language) ?? find(FALLBACK) ?? markdown;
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
