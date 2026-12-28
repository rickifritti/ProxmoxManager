import type { DatabaseSync } from 'node:sqlite';
import { byDanger } from '../../security.ts';
import type { ClosedHole, SecurityInfo } from '../../types.ts';

const HOUR = 3_600_000;
/** GitHub allows 60 requests per hour without an account, and the releases need some of them. */
const TTL = 24 * HOUR;
const RETRY_AFTER = HOUR / 4;
const PAGES = 5;
export const GITHUB = 'https://api.github.com/repos';

/** One entry of a security advisory. All of it is written by hand, so the forms differ a lot. */
interface Affected {
	name: string;
	range: string;
	patched: string;
}
interface Advisory {
	id: string;
	url: string;
	score: number | null;
	affected: Affected[];
}
interface Version {
	parts: number[];
	/** For example "beta.2". It comes before the version without it. */
	early: string | null;
}

function parseVersion(text: string): Version | null {
	const match = /^v?\.?(\d+(?:\.\d+)*)(?:[-.~]?((?:alpha|beta|rc|ea|pre|dev)[\w.-]*))?(?:\+\S*)?$/i.exec(text.trim());
	return match ? { parts: match[1]!.split('.').map(Number), early: match[2]?.toLowerCase() ?? null } : null;
}
function compare(a: Version, b: Version): number {
	for (let i = 0; i < Math.max(a.parts.length, b.parts.length); i++) {
		const difference = (a.parts[i] ?? 0) - (b.parts[i] ?? 0);
		if (difference !== 0) return difference;
	}
	if (a.early === b.early) return 0;
	if (a.early === null) return 1;
	return b.early === null ? -1 : a.early.localeCompare(b.early, 'en', { numeric: true });
}

/** `open`: the version itself does not belong to it. `only`: just this one version is named. */
interface Range {
	low?: { version: Version; open: boolean };
	high?: { version: Version; open: boolean };
	only?: Version;
}
/** null: written in a way that cannot be read for sure */
function parseRange(text: string): Range | null {
	const plain = text.replaceAll('≤', '<=').replaceAll('≥', '>=').replaceAll('&&', ',').replaceAll('–', '-').trim();
	if (plain === '' || plain === '*' || /^all( versions)?$/i.test(plain)) return {};
	const between = /^(v?\.?[\d.]+)\s*-\s*(v?\.?[\d.]+)$/.exec(plain);
	if (between) {
		const [low, high] = [parseVersion(between[1]!), parseVersion(between[2]!)];
		return low && high ? { low: { version: low, open: false }, high: { version: high, open: false } } : null;
	}
	const single = /^=?\s*([^\s,<>=]+)$/.exec(plain);
	if (single) {
		const only = parseVersion(single[1]!);
		return only && { only };
	}
	const [, above, from, below, to] = /^(?:(>=?)\s*([^\s,<>=]+))?\s*,?\s*(?:(<=?)\s*([^\s,<>=]+))?$/.exec(plain) ?? [];
	const [low, high] = [from ? parseVersion(from) : undefined, to ? parseVersion(to) : undefined];
	if ((!from && !to) || low === null || high === null) return null;
	return {
		...(low ? { low: { version: low, open: above === '>' } } : {}),
		...(high ? { high: { version: high, open: below === '<' } } : {})
	};
}

export type Verdict = 'closed' | 'other' | 'unclear';
/** Whether an update from one version to another closes a hole. In doubt it is unclear, never "no". */
export function judge({ range: rangeText, patched }: Pick<Affected, 'range' | 'patched'>, fromText: string, toText: string): Verdict {
	const [from, to] = [parseVersion(fromText), parseVersion(toText)];
	if (!from || !to) return 'unclear';
	const fixes = patched.split(',').map((part) => part.replace(/^\s*>?=?/, '').trim()).filter(Boolean).map(parseVersion);
	const range = parseRange(rangeText);
	if (range?.low) {
		const position = compare(from, range.low.version);
		if (position < 0 || (position === 0 && range.low.open)) return 'other';
	}
	if (fixes.length > 1 || fixes.includes(null)) {
		// Several branches, each with its own fix. Clear only for someone who already has the newest.
		const known = fixes.filter((fix) => fix !== null);
		return known.length === fixes.length && known.every((fix) => compare(from, fix) >= 0) ? 'other' : 'unclear';
	}
	const fix = fixes[0] ?? null;
	if (fix && (compare(from, fix) >= 0 || compare(to, fix) < 0)) {
		// "< 2.4.1, fixed in 2.5.0" says nothing about what lies between.
		const high = range?.high;
		return high?.open && compare(from, high.version) < 0 && compare(to, high.version) >= 0 && compare(to, fix) < 0 ? 'unclear' : 'other';
	}
	if (!range) return 'unclear';
	// From here on the fix lies between the two versions, or none is named.
	if (range.only) {
		const position = compare(from, range.only);
		if (!fix) return position === 0 ? 'unclear' : 'other';
		// Often only the version that was tested is named. Older ones may have the hole too.
		return position >= 0 ? 'closed' : 'unclear';
	}
	if (range.high) {
		const { version, open } = range.high;
		const position = compare(from, version);
		if (position > 0 || (position === 0 && open)) return fix && !open ? 'unclear' : 'other';
		if (fix) return 'closed';
		if (compare(to, version) < 0 || (compare(to, version) === 0 && !open)) return 'other';
		return open ? 'closed' : 'unclear';
	}
	return fix ? 'closed' : 'other';
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Parts of a project with versions of their own, which do not run in the container */
const ELSEWHERE = /\b(cli|desktop|android|ios|mobile|extension|helm|chart|sdk)\b/i;

function judgeAll({ affected }: Advisory, names: string[], from: string, to: string): Verdict {
	const verdicts = affected.map((entry): Verdict => {
		if (ELSEWHERE.test(entry.name) && !names.some((name) => ELSEWHERE.test(name))) return 'other';
		const verdict = judge(entry, from, to);
		const name = plain(entry.name);
		// The hole may be in something that only belongs to the app, and then the versions mean something else.
		return verdict === 'closed' && name !== '' && !names.some((own) => name.includes(plain(own))) ? 'unclear' : verdict;
	});
	return verdicts.includes('closed') ? 'closed' : verdicts.includes('unclear') ? 'unclear' : 'other';
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
/** Everything from the web is checked, and only what is needed is kept. */
function readAdvisories(answer: unknown): Advisory[] {
	if (!Array.isArray(answer)) throw new Error('Unerwartete Antwort');
	return (answer as Record<string, unknown>[]).flatMap((entry) => {
		const id = [entry.cve_id, entry.ghsa_id].map(text).find((name) => /^(CVE-\d{4}-\d{4,10}|GHSA(-[0-9a-z]{4}){3})$/.test(name));
		const url = text(entry.html_url);
		if (!id || !url.startsWith('https://github.com/') || entry.withdrawn_at) return [];
		const { cvss_v3: three, cvss_v4: four } = (entry.cvss_severities ?? {}) as Record<string, { score?: unknown } | null | undefined>;
		// Without a score GitHub says 0 or null.
		const score = [three?.score, four?.score].find((value) => typeof value === 'number' && value > 0 && value <= 10) as number | undefined;
		const affected = (Array.isArray(entry.vulnerabilities) ? (entry.vulnerabilities as Record<string, unknown>[]) : []).map((part) => ({
			name: text((part.package as { name?: unknown } | null)?.name).trim(),
			range: text(part.vulnerable_version_range),
			patched: text(part.patched_versions)
		}));
		return [{ id, url, score: score ?? null, affected }];
	});
}

export interface AppUpdate {
	title: string;
	/** For example "immich-app/immich" */
	repo: string;
	/** What the app is called in the community scripts */
	script: string;
	from: string;
	to: string;
}

/**
 * Tells which known holes an update of an app closes, from the advisories that its project has
 * published on GitHub. Only the name of the project is sent.
 */
export function createAdvisories(db: DatabaseSync, loadExploited: () => Promise<string[] | null>, load: typeof fetch = fetch) {
	const failed = new Map<string, number>();
	const running = new Set<string>();
	let exploited: { ids: string[] | null; until: number } = { ids: null, until: 0 };
	let queue: Promise<unknown> = Promise.resolve();

	function remembered(repo: string): { list: Advisory[]; fresh: boolean } | null {
		const row = db.prepare('SELECT value, fetched_at FROM web_cache WHERE key = ?').get(`advisories:${repo}`) as { value: string; fetched_at: number } | undefined;
		return row ? { list: JSON.parse(row.value) as Advisory[], fresh: Date.now() - row.fetched_at < TTL } : null;
	}

	async function ask(repo: string) {
		const list: Advisory[] = [];
		const start = `${GITHUB}/${repo}/security-advisories?state=published&per_page=100`;
		let url: string | undefined = start;
		for (let page = 0; url && page < PAGES; page++) {
			// No account, and a name that says nothing about the user.
			const response: Response = await load(url, { headers: { 'user-agent': 'update-check', accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) });
			if (!response.ok && response.status !== 404) throw new Error(String(response.status));
			if (response.ok) list.push(...readAdvisories(await response.json()));
			const next: string | undefined = /<([^>]+)>; rel="next"/.exec(response.headers.get('link') ?? '')?.[1];
			url = next?.startsWith('https://api.github.com/') ? next : undefined;
		}
		db.prepare('INSERT OR REPLACE INTO web_cache (key, value, fetched_at) VALUES (?, ?, ?)').run(`advisories:${repo}`, JSON.stringify(list), Date.now());
	}

	function start(repo: string) {
		if (running.has(repo)) return;
		running.add(repo);
		queue = queue
			.then(async () => {
				if (Date.now() > exploited.until) {
					const ids = await loadExploited();
					exploited = { ids, until: Date.now() + (ids ? TTL : RETRY_AFTER) };
				}
				if (!remembered(repo)?.fresh) await ask(repo);
			})
			.catch(() => failed.set(repo, Date.now()))
			.finally(() => running.delete(repo));
	}

	return {
		/** Answers at once with what is known, and looks up the rest in the background. */
		view({ title, repo, script, from, to }: AppUpdate): SecurityInfo {
			const known = remembered(repo);
			const justFailed = Date.now() - (failed.get(repo) ?? 0) < RETRY_AFTER;
			if ((!known?.fresh || Date.now() > exploited.until) && !justFailed) start(repo);
			if (!known && !justFailed) return { state: 'checking' };
			const list = known?.list ?? [];
			const names = [repo.split('/')[1]!, script];
			const verdicts = list.map((advisory) => ({ advisory, verdict: judgeAll(advisory, names, from, to) }));
			const holes = new Map<string, ClosedHole>();
			for (const { advisory: { id, score, url }, verdict } of verdicts) {
				if (verdict === 'closed') holes.set(id, { id, score, exploited: exploited.ids?.includes(id) ?? false, url });
			}
			return {
				state: 'ready',
				changes: [{
					title, packages: [title], from, to, security: holes.size > 0, foreign: false, packedAgain: null, kernel: false,
					// A project that has never published anything may still have holes.
					holes: list.length > 0 ? [...holes.values()].sort(byDanger) : null
				}],
				missing: 0,
				app: { unclear: verdicts.filter(({ verdict }) => verdict === 'unclear').length, silent: known !== null && list.length === 0 },
				exploitedKnown: holes.size === 0 || exploited.ids !== null,
				offline: known === null
			};
		},
		/** For tests: until nothing is being looked up any more */
		settled: () => queue
	};
}

export type Advisories = ReturnType<typeof createAdvisories>;
