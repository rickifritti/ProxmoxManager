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

/** How far each value of CVSS 4 is from the worst one */
const steps: Record<string, Record<string, number>> = {
	AV: { N: 0, A: 1, L: 2, P: 3 },
	PR: { N: 0, L: 1, H: 2 },
	UI: { N: 0, P: 1, A: 2 },
	AC: { L: 0, H: 1 },
	AT: { N: 0, P: 1 },
	...Object.fromEntries(['VC', 'VI', 'VA', 'SC', 'SI', 'SA'].map((name) => [name, { H: 0, L: 1, N: 2 }]))
};
/**
 * The scores of the groups of CVSS 4, as far as a base score needs them. From the calculator of FIRST,
 * https://github.com/FIRSTdotorg/cvss-v4-calculator, Copyright FIRST, Red Hat, and contributors, BSD-2-Clause.
 * First how easy the attack is (two digits), then the damage to the system itself, then that to others.
 */
const groups: Record<string, Record<string, [number, number]>> = {
	'00': { '00': [10, 9.3], '01': [9.6, 9], '10': [9.3, 8.8], '11': [9.2, 8], '21': [7.9, 6.9] },
	'01': { '00': [9.5, 9.2], '01': [9.1, 8.1], '10': [9.2, 8.4], '11': [8.2, 7], '21': [7.1, 6.3] },
	'10': { '00': [9.4, 8.7], '01': [8.9, 7.5], '10': [8.6, 7.2], '11': [7.6, 5.7], '21': [6.5, 5.3] },
	'11': { '00': [9, 7.7], '01': [7.7, 6.6], '10': [7.4, 6.1], '11': [5.9, 5.2], '21': [5.8, 2.3] },
	'20': { '00': [8.6, 7], '01': [7.4, 5.4], '10': [7.2, 5.3], '11': [5.7, 3.6], '21': [4.7, 2.4] },
	'21': { '00': [7.3, 5.4], '01': [5.5, 4.3], '10': [6.1, 4.6], '11': [5.1, 1.8], '21': [2.4, 1] }
};

/** See https://www.first.org/cvss/v4.0/specification-document. Threat and environment do not count here. */
function baseScore4(metrics: Map<string, string>): number | null {
	const distance = (...names: string[]) => names.reduce((sum, name) => sum + (steps[name]![metrics.get(name) ?? ''] ?? NaN), 0);
	const [reach, effort, own, others] = [distance('AV', 'PR', 'UI'), distance('AC', 'AT'), distance('VC', 'VI', 'VA'), distance('SC', 'SI', 'SA')];
	if ([reach, effort, own, others].some(Number.isNaN)) return null;
	if (own === 6 && others === 6) return 0;
	const is = (name: string, value: string) => metrics.get(name) === value;
	const open = [is('AV', 'N'), is('PR', 'N'), is('UI', 'N')];
	const a = open.every(Boolean) ? 0 : open.some(Boolean) && !is('AV', 'P') ? 1 : 2;
	const b = effort === 0 ? 0 : 1;
	const c = is('VC', 'H') && is('VI', 'H') ? '00' : ['VC', 'VI', 'VA'].some((name) => is(name, 'H')) ? '10' : '21';
	const d = ['SC', 'SI', 'SA'].some((name) => is(name, 'H')) ? 0 : 1;
	const score = (group: string, damage = c, other = d) => groups[group]?.[damage]?.[other];
	const top = score(`${a}${b}`)!;
	const below = { '00': Math.max(score(`${a}${b}`, '01')!, score(`${a}${b}`, '10')!), '10': score(`${a}${b}`, '11'), '21': undefined }[c];
	// Each part: the score of the next lower group, how far the vector is on the way there, and how long that way is.
	const parts: [number | undefined, number, number][] = [
		[score(`${a + 1}${b}`), reach - [0, 1, 3][a]!, [1, 4, 5][a]!],
		[score(`${a}${b + 1}`), effort - b, b + 1],
		[below, own - { '00': 0, '10': 1, '21': 3 }[c], { '00': 7, '10': 8, '21': 10 }[c]],
		[score(`${a}${b}`, c, d + 1), others - [0, 3][d]!, [5, 4][d]!]
	];
	const lower = parts.filter(([next]) => next !== undefined);
	// One more counts without a distance: whether attacks are known, which a base score leaves open.
	const mean = lower.reduce((sum, [next, way, length]) => sum + (top - next!) * ((way * 0.1) / (length * 0.1)), 0) / (lower.length + 1);
	return Math.round(Math.max(top - mean, 0) * 10) / 10;
}

/**
 * The base score of a CVSS 3 or CVSS 4 vector, for version 3 see
 * https://www.first.org/cvss/v3.1/specification-document. null for anything else: version 2 cannot be compared with this.
 */
export function baseScore(vector: string): number | null {
	if (!/^CVSS:(3\.[01]|4\.0)\//.test(vector)) return null;
	const metrics = new Map(vector.split('/').slice(1).map((part) => part.split(':') as [string, string]));
	if (vector.startsWith('CVSS:4')) return baseScore4(metrics);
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
