import german from '../i18n/de/index.ts';
import type { Texts } from '../i18n/index.ts';
import type { Kept } from '../i18n/kept.ts';

const GAP = '\0';

/**
 * Some programs outside the app always write German: the agent on the hosts and
 * the update in the container. Their own lines are recognised by the German
 * texts, so the app can show them in the language of the reader. Everything
 * else, such as the output of a command, stays as it is.
 */
export function recogniser<Page extends keyof Texts>(page: Page, group: keyof Texts[Page] & string): (line: string) => Kept {
	const patterns = Object.entries(german.texts[page][group] as Record<string, string | ((...values: string[]) => string)>)
		.map(([key, text]) => {
			const parts = (typeof text === 'string' ? text : text(...Array<string>(text.length).fill(GAP))).split(GAP);
			const pattern = new RegExp(`^${parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`, 's');
			return { key, pattern, fixed: parts.join('').length };
		})
		// "Snapshot löschen: x" also looks like "Snapshot x", so the one with more fixed text comes first.
		.sort((a, b) => b.fixed - a.fixed);
	return (line) => {
		for (const { key, pattern } of patterns) {
			const values = pattern.exec(line)?.slice(1);
			if (values) return { text: [page, group, key], values };
		}
		return line;
	};
}
