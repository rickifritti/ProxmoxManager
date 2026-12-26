import type { Problem } from '../types.ts';
import { t, type Texts } from './index.ts';

/**
 * A text that is remembered, in memory or in the database: its place in the
 * texts and its values. It gets its language only when someone looks at it.
 * A plain string is shown as it is, like those from before v1.1.0.
 */
export type Kept = string | KeptText;
interface KeptText {
	text: string[];
	values?: (Kept | number | string[])[];
}
export type KeptProblem = Record<keyof Problem, Kept>;

const PLACE = Symbol('place');
/** Stands in for the texts and writes down which one is asked for. */
const recorder = (text: string[], values?: KeptText['values']): unknown =>
	new Proxy(() => undefined, {
		get: (_, key) => (key === PLACE ? { text, ...(values ? { values } : {}) } : recorder([...text, String(key)])),
		// A text can be a value of another one.
		apply: (_target, _self, given: unknown[]) => recorder(text, given.map((value) => (typeof value === 'function' ? placeOf(value) : value)) as KeptText['values'])
	});
function placeOf(picked: unknown): KeptText {
	const place = (picked as { [PLACE]?: KeptText })[PLACE];
	if (!place) throw new Error('Only a text itself can be remembered, not something made of it');
	return place;
}

/** For example keep((texts) => texts.schedules.reasons.backup). It has to be exactly one text, with or without values. */
export const keep = (pick: (texts: Texts) => string): Kept => placeOf(pick(recorder([]) as Texts));

export function keepProblem(pick: (texts: Texts) => { title: string; hint: string }, detail: Kept): KeptProblem {
	const { text } = placeOf(pick(recorder([]) as Texts));
	return { title: { text: [...text, 'title'] }, hint: { text: [...text, 'hint'] }, detail };
}

/** Lets one remembered text be a value of another. Only for use inside keep(). */
export const inner = (kept: Kept): string => kept as string;

export function show(kept: Kept): string {
	if (typeof kept === 'string') return kept;
	let found: unknown = t();
	for (const key of kept.text) found = typeof found === 'object' && found !== null && Object.hasOwn(found, key) ? (found as Record<string, unknown>)[key] : undefined;
	if (typeof found === 'string') return found;
	// The text may have been removed since it was remembered.
	if (typeof found !== 'function') return t().general.unknown;
	const values = (kept.values ?? []).map((value) => (typeof value === 'object' && !Array.isArray(value) ? show(value) : value));
	return (found as (...values: unknown[]) => string)(...values);
}

/** For a column of the database. What is in there from before v1.1.0 is plain text. */
export const pack = (kept: Kept): string => (typeof kept === 'string' ? kept : JSON.stringify(kept));
export const unpack = (stored: string): Kept => (stored.startsWith('{"text":[') ? (JSON.parse(stored) as KeptText) : stored);

export const showProblem = ({ title, hint, detail }: KeptProblem): Problem => ({ title: show(title), hint: show(hint), detail: show(detail) });
