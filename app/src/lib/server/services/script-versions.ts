/** Compares versions by the same rules as the community scripts, so that the app and the update command agree. */

/** Only a v right before a number belongs to the number. "vault-1.0" keeps its name. */
export const stripV = (version: string): string => version.replace(/^v(?=\d)/i, '');

const LABELS: Record<string, number> = { dev: 1, alpha: 2, beta: 3, preview: 4, pre: 4, rc: 5 };
const FINAL = 9;
/** A version that is directly followed by the label of an early release, for example 2.0.0-rc.1 */
const EARLY = /^\D*\d+(?:\.\d+)*[-._+]?(?:dev|alpha|beta|preview|pre|rc)(?=[-._0-9]|$)/i;
export const isEarly = (tag: string): boolean => EARLY.test(tag);

const numbers = (text: string): number[] => (text.match(/\d+/g) ?? []).map(Number);

function keyOf(version: string): number[] {
	const text = version.replace(/^\D*/, '').toLowerCase();
	const core = /^\d+(?:\.\d+)*/.exec(text)?.[0] ?? '';
	const rest = text.slice(core.length);
	const label = /^[-._+]?(dev|alpha|beta|preview|pre|rc)(?=[-._0-9]|$)/.exec(rest)?.[1];
	const revision = /\d([a-z])$/.exec(text)?.[1];
	const parts = numbers(core);
	while (parts.length < 6) parts.push(0);
	return [...parts, label ? LABELS[label]! : FINAL, ...numbers(rest), ...(revision ? [revision.charCodeAt(0) - 96] : [])];
}

export function compareVersions(a: string, b: string): number {
	const [left, right] = [keyOf(a), keyOf(b)];
	for (let i = 0; i < Math.max(left.length, right.length); i++) {
		const difference = (left[i] ?? -1) - (right[i] ?? -1);
		if (difference !== 0) return difference;
	}
	return 0;
}

export const highestVersion = (versions: string[]): string | null => versions.toSorted(compareVersions).at(-1) ?? null;

/** 20260823 and nightly-20260511-414 are not on one scale. */
const hasSteps = (version: string) => /\d[._-]\d/.test(version);

/** Whether an update would change nothing or go backwards. What cannot be compared counts as different. */
export const isUpToDate = (installed: string, latest: string): boolean =>
	installed === latest || (hasSteps(installed) === hasSteps(latest) && compareVersions(installed, latest) >= 0);

/** Leaves out what stands before the number, for example "release-" or "@papra/app@" */
export const shortVersion = (version: string): string => (/^\D*\d/.test(version) ? version.replace(/^\D+/, '') : version);

/** Packages of Debian look like 1:11.8.3+maria~deb13-1. People know the part in the middle. */
export function packageVersions(from: string, to: string): [from: string, to: string] {
	const short = (version: string) => /^(?:\d+:)?(\d[\w.]*)/.exec(version)?.[1] ?? version;
	// If only the packaging is new, the short form would be the same twice.
	return short(from) === short(to) && from !== to ? [from, to] : [short(from), short(to)];
}
