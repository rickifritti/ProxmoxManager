const weights: Record<string, Record<string, number>> = {
	AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 },
	AC: { L: 0.77, H: 0.44 },
	UI: { N: 0.85, R: 0.62 },
	C: { H: 0.56, L: 0.22, N: 0 },
	I: { H: 0.56, L: 0.22, N: 0 },
	A: { H: 0.56, L: 0.22, N: 0 }
};
const privileges: Record<string, Record<string, number>> = {
	U: { N: 0.85, L: 0.62, H: 0.27 },
	C: { N: 0.85, L: 0.68, H: 0.5 }
};

/** Rounds up to one digit, the way the standard describes it. */
function roundUp(value: number): number {
	const whole = Math.round(value * 100_000);
	return whole % 10_000 === 0 ? whole / 100_000 : (Math.floor(whole / 10_000) + 1) / 10;
}

/**
 * The base score of a CVSS 3 vector, see https://www.first.org/cvss/v3.1/specification-document.
 * null for anything else: version 4 needs large tables, and version 2 cannot be compared with this.
 */
export function baseScore(vector: string): number | null {
	if (!/^CVSS:3\.[01]\//.test(vector)) return null;
	const metrics = new Map(vector.split('/').slice(1).map((part) => part.split(':') as [string, string]));
	const weight = (name: string) => weights[name]?.[metrics.get(name) ?? ''];
	const scope = metrics.get('S') ?? '';
	const values = [weight('AV'), weight('AC'), weight('UI'), privileges[scope]?.[metrics.get('PR') ?? ''], weight('C'), weight('I'), weight('A')];
	if (values.some((value) => value === undefined)) return null;
	const [av, ac, ui, pr, c, i, a] = values as [number, number, number, number, number, number, number];
	const base = 1 - (1 - c) * (1 - i) * (1 - a);
	const changed = scope === 'C';
	const impact = changed ? 7.52 * (base - 0.029) - 3.25 * (base - 0.02) ** 15 : 6.42 * base;
	if (impact <= 0) return 0;
	return roundUp(Math.min((changed ? 1.08 : 1) * (impact + 8.22 * av * ac * pr * ui), 10));
}
