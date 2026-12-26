import { locale } from './i18n/index.ts';
import type { ClosedHole, PackageChange, SecurityInfo } from './types.ts';

type Ready = Extract<SecurityInfo, { state: 'ready' }>;

/** The names of the CVSS standard */
export function severity(score: number | null): { label: string; level: 'bad' | 'warn' | 'low' | 'unknown' } {
	if (score === null) return { label: 'Score unbekannt', level: 'unknown' };
	if (score >= 9) return { label: 'Kritisch', level: 'bad' };
	if (score >= 7) return { label: 'Hoch', level: 'warn' };
	if (score >= 4) return { label: 'Mittel', level: 'low' };
	return { label: 'Niedrig', level: 'low' };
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

const packages = (count: number) => (count === 1 ? '1 Paket' : `${count} Paketen`);
export const packageCount = (changes: PackageChange[]) => changes.reduce((sum, change) => sum + change.packages.length, 0);

/** For example "Schließt 6 Lücken, höchster Score 8,8". What is unknown never counts as "no hole". */
export function securityText(info: Ready): string {
	const holes = closedHoles(info);
	const unknown = packageCount(info.changes.filter((change) => change.holes === null)) + info.missing;
	if (holes.length === 0 && unknown > 0 && info.changes.every((change) => change.holes === null)) return 'Unbekannt, welche Lücken das schließt';
	const scores = holes.flatMap((hole) => hole.score ?? []);
	const best = scores.length > 0 ? `, höchster Score ${scoreText(Math.max(...scores))}` : '';
	const text = holes.length === 0 ? 'Schließt keine bekannten Lücken' : `Schließt ${holes.length === 1 ? '1 Lücke' : `${holes.length} Lücken`}${best}`;
	return unknown > 0 ? `${text}. Bei ${packages(unknown)} unbekannt` : text;
}
