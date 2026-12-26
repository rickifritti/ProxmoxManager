import german from '../../i18n/de/index.ts';
import { show, type Kept } from '../../i18n/kept.ts';

/**
 * The agent on the hosts always writes German. Its own lines are recognised by
 * the German texts and shown in the language of the reader. So nobody has to
 * update the agent for this, and old logs are translated too.
 */
type Group = 'log' | 'details';
const GAP = '\0';

function patternsOf(group: Group): { key: string; pattern: RegExp }[] {
	return Object.entries(german.texts.helper[group])
		.map(([key, text]) => {
			const parts = (typeof text === 'string' ? text : (text as (...values: string[]) => string)(...Array<string>(text.length).fill(GAP))).split(GAP);
			const pattern = new RegExp(`^${parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`);
			return { key, pattern, fixed: parts.join('').length };
		})
		// "Snapshot löschen: x" also looks like "Snapshot x", so the one with more fixed text comes first.
		.sort((a, b) => b.fixed - a.fixed);
}
const patterns = { log: patternsOf('log'), details: patternsOf('details') };

/** Everything else, such as the output of an update command, stays as it is. */
function recognise(group: Group, line: string): Kept {
	for (const { key, pattern } of patterns[group]) {
		const values = pattern.exec(line)?.slice(1);
		if (values) return { text: ['helper', group, key], values };
	}
	return line;
}

/** A part of a log in whole lines, as the agent sends it */
export const translateLog = (text: string): string => text.split('\n').map((line) => show(recognise('log', line))).join('\n');

/** The original message of a failed job, to be remembered */
export const detailText = (detail: string): Kept => recognise('details', detail);
