import { locale, t } from './i18n/index.ts';
import type { ClosedHole, PackageChange, SecurityInfo } from './types.ts';

type Ready = Extract<SecurityInfo, { state: 'ready' }>;

/** The names of the CVSS standard */
export function severity(score: number | null): { label: string; level: 'bad' | 'warn' | 'low' | 'unknown' } {
	const { severity: names } = t().security;
	if (score === null) return { label: names.unknown, level: 'unknown' };
	if (score >= 9) return { label: names.critical, level: 'bad' };
	if (score >= 7) return { label: names.high, level: 'warn' };
	if (score >= 4) return { label: names.medium, level: 'low' };
	return { label: names.low, level: 'low' };
}
export const scoreText = (score: number) => score.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Already exploited first, then by score. An unknown score comes last. */
export const byDanger = (a: ClosedHole, b: ClosedHole) =>
	Number(b.exploited) - Number(a.exploited) || (b.score ?? -1) - (a.score ?? -1) || a.id.localeCompare(b.id, 'en', { numeric: true });

/** One hole can be closed by several packages, but counts once. */
export function closedHoles({ changes }: Ready): ClosedHole[] {
	const holes = new Map(changes.flatMap((change) => change.holes ?? []).map((hole) => [hole.id, hole]));
	return [...holes.values()].sort(byDanger);
}

export const packageCount = (changes: PackageChange[]) => changes.reduce((sum, change) => sum + change.packages.length, 0);

/** For example "Schließt 6 Lücken, höchster Score 8,8". What is unknown never counts as "no hole". */
export function securityText(info: Ready): string {
	const text = t().security;
	const holes = closedHoles(info);
	const unknown = packageCount(info.changes.filter((change) => change.holes === null)) + info.missing;
	if (holes.length === 0 && unknown > 0 && info.changes.every((change) => change.holes === null)) return text.unknown;
	const scores = holes.flatMap((hole) => hole.score ?? []);
	const closes = holes.length === 0 ? text.closesNone : text.closes(holes.length, scores.length > 0 ? scoreText(Math.max(...scores)) : null);
	const unclear = info.app?.unclear ?? 0;
	return [closes, ...(unknown > 0 ? [text.unknownFor(unknown)] : []), ...(unclear > 0 ? [text.unclearFor(unclear)] : [])].join('. ');
}
