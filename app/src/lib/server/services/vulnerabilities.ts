import type { DatabaseSync } from 'node:sqlite';
import { byDanger } from '../../security.ts';
import type { ClosedHole, PackageChange, SecurityInfo } from '../../types.ts';
import type { HelperPackage, HelperSystem } from '../helper/source.ts';
import { baseScore } from './cvss.ts';

const HOUR = 3_600_000;
const VERSION_TTL = 12 * HOUR;
const SCORE_TTL = 72 * HOUR;
/** A new hole often gets its score days later. */
const NO_SCORE_TTL = 24 * HOUR;
const EXPLOITED_TTL = 24 * HOUR;
/** A result is worked out again after this time, or sooner if something was missing. */
const RESULT_TTL = 6 * HOUR;
const RETRY_AFTER = HOUR / 4;
/** Versions that no container has any more are forgotten. */
const FORGET_AFTER = 30 * 24 * HOUR;

export const OSV = 'https://api.osv.dev/v1';
export const EXPLOITED = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const BATCH = 200;
const PARALLEL = 8;

const HOLE = /^(DEBIAN|UBUNTU)-(CVE-\d{4}-\d{4,10})$/;
/** Kernel packages, for example linux-libc-dev, but not every source that starts like this */
const KERNEL = /^linux(-(signed|meta|hwe|restricted|firmware|aws|azure|gcp|oem)\b.*)?$/;
const isKernel = ({ source, foreign }: HelperPackage) => !foreign && source !== null && KERNEL.test(source);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : []);

interface Lookup {
	name: string;
	version: string;
}
interface Work {
	system: string;
	packages: HelperPackage[];
	missing: number;
}

/** "Debian 13" is "Debian:13" there. null: a system or version that it does not know. */
const ecosystem = (system: string) => (/^(Debian|Ubuntu) \d+(\.\d+)?$/.test(system) ? system.replace(' ', ':') : null);

/** Packages from the same source close the same holes, so they are shown together. */
function group(packages: HelperPackage[]): { entry: HelperPackage; names: string[]; security: boolean }[] {
	const groups = new Map<string, { entry: HelperPackage; names: string[]; security: boolean }>();
	for (const entry of packages) {
		const key = entry.source && !entry.foreign ? JSON.stringify([entry.source, entry.sourceFrom, entry.sourceTo, entry.from === null]) : `package ${entry.name}`;
		const known = groups.get(key);
		if (known) {
			known.names.push(entry.name);
			known.security ||= entry.security;
		} else groups.set(key, { entry, names: [entry.name], security: entry.security });
	}
	return [...groups.values()];
}

/**
 * Tells which known holes an update closes: those of the installed version that the new
 * one no longer has. Only names and versions of packages from Debian and Ubuntu are sent.
 */
export function createVulnerabilities(db: DatabaseSync, load: typeof fetch = fetch) {
	const results = new Map<string, { value: SecurityInfo; until: number }>();
	const running = new Set<string>();
	let queue: Promise<unknown> = Promise.resolve();

	function remembered(key: string, ttl: (value: unknown) => number): { value: unknown; fresh: boolean } | null {
		const row = db.prepare('SELECT value, fetched_at FROM web_cache WHERE key = ?').get(key) as { value: string; fetched_at: number } | undefined;
		if (!row) return null;
		const value: unknown = JSON.parse(row.value);
		return { value, fresh: Date.now() - row.fetched_at < ttl(value) };
	}
	const remember = (key: string, value: unknown) =>
		void db.prepare('INSERT OR REPLACE INTO web_cache (key, value, fetched_at) VALUES (?, ?, ?)').run(key, JSON.stringify(value), Date.now());

	async function request(url: string, body?: unknown): Promise<unknown> {
		// No account, and a name that says nothing about the user.
		const response = await load(url, {
			headers: { 'user-agent': 'update-check', ...(body ? { 'content-type': 'application/json' } : {}) },
			signal: AbortSignal.timeout(20_000),
			...(body ? { method: 'POST', body: JSON.stringify(body) } : {})
		});
		if (response.status === 404) return null;
		if (!response.ok) throw new Error(String(response.status));
		return response.json();
	}

	const versionKey = (eco: string, { name, version }: Lookup) => `osv:${eco}:${name}:${version}`;

	/** Asks for the holes of many versions at once. Every answer has to be complete, or the comparison would be wrong. */
	async function askVersions(eco: string, lookups: Lookup[]) {
		let open = lookups.map((lookup) => ({ lookup, ids: [] as string[], page: undefined as string | undefined }));
		for (let round = 0; open.length > 0; round++) {
			if (round === 20) throw new Error('Zu viele Seiten');
			const next: typeof open = [];
			for (let start = 0; start < open.length; start += BATCH) {
				const part = open.slice(start, start + BATCH);
				const answer = (await request(`${OSV}/querybatch`, {
					queries: part.map(({ lookup, page }) => ({
						version: lookup.version,
						package: { name: lookup.name, ecosystem: eco },
						...(page ? { page_token: page } : {})
					}))
				})) as { results?: ({ vulns?: { id?: unknown }[]; next_page_token?: string } | null)[] } | null;
				if (answer?.results?.length !== part.length) throw new Error('Unerwartete Antwort');
				answer.results.forEach((result, index) => {
					const entry = part[index]!;
					entry.ids.push(...strings(result?.vulns?.map((hole) => hole.id)).filter((id) => HOLE.test(id)));
					entry.page = result?.next_page_token || undefined;
					if (entry.page) next.push(entry);
					else remember(versionKey(eco, entry.lookup), entry.ids);
				});
			}
			open = next;
		}
	}

	async function askScore(id: string) {
		const hole = (await request(`${OSV}/vulns/${id}`)) as { severity?: { score?: unknown }[] } | null;
		const scores = strings(hole?.severity?.map((entry) => entry.score)).flatMap((vector) => baseScore(vector) ?? []);
		// Sometimes two sources disagree. The worse one counts.
		remember(`score:${id}`, scores.length > 0 ? Math.max(...scores) : null);
	}

	async function askExploited() {
		const list = (await request(EXPLOITED)) as { vulnerabilities?: { cveID?: unknown }[] } | null;
		const ids = strings(list?.vulnerabilities?.map((entry) => entry.cveID));
		if (ids.length === 0) throw new Error('Leere Liste');
		remember('exploited', ids);
	}

	async function work({ system, packages, missing }: Work): Promise<{ value: SecurityInfo; complete: boolean }> {
		const eco = ecosystem(system);
		const groups = group(packages);
		let complete = true;
		const attempt = async (job: () => Promise<unknown>) => {
			try {
				await job();
			} catch {
				complete = false;
			}
		};
		const comparable = ({ foreign, source, sourceFrom, sourceTo }: HelperPackage) => !foreign && source && sourceFrom && sourceTo;

		if (eco) {
			const wanted = new Map<string, Lookup>();
			for (const { entry } of groups) {
				if (!comparable(entry) || isKernel(entry)) continue;
				for (const version of [entry.sourceFrom!, entry.sourceTo!]) {
					const lookup = { name: entry.source!, version };
					const key = versionKey(eco, lookup);
					if (!remembered(key, () => VERSION_TTL)?.fresh) wanted.set(key, lookup);
				}
			}
			if (wanted.size > 0) await attempt(() => askVersions(eco, [...wanted.values()]));
		}

		const idsOf = (name: string, version: string) => {
			const known = remembered(versionKey(eco!, { name, version }), () => VERSION_TTL);
			return known ? strings(known.value) : null;
		};
		/** null: not known */
		function closed(entry: HelperPackage): string[] | null {
			// Something new cannot close a hole.
			if ((entry.from === null && !entry.foreign) || isKernel(entry)) return [];
			if (!eco || !comparable(entry)) return null;
			const [before, after] = [idsOf(entry.source!, entry.sourceFrom!), idsOf(entry.source!, entry.sourceTo!)];
			return before && after ? before.filter((id) => !after.includes(id)) : null;
		}
		const found = groups.map((entry) => ({ ...entry, ids: closed(entry.entry) }));

		const ids = [...new Set(found.flatMap((entry) => entry.ids ?? []))];
		const unscored = ids.filter((id) => !remembered(`score:${id}`, (value) => (value === null ? NO_SCORE_TTL : SCORE_TTL))?.fresh);
		await Promise.all(
			Array.from({ length: PARALLEL }, async () => {
				for (let id = unscored.pop(); id; id = unscored.pop()) await attempt(() => askScore(id!));
			})
		);
		if (ids.length > 0 && !remembered('exploited', () => EXPLOITED_TTL)?.fresh) await attempt(askExploited);
		const exploited = remembered('exploited', () => EXPLOITED_TTL);
		const isExploited = new Set(strings(exploited?.value));

		const holeOf = (id: string): ClosedHole => {
			const [, from, cve] = HOLE.exec(id)!;
			const score = remembered(`score:${id}`, () => SCORE_TTL)?.value;
			return {
				id: cve!,
				score: typeof score === 'number' ? score : null,
				exploited: isExploited.has(cve!),
				url: from === 'UBUNTU' ? `https://ubuntu.com/security/${cve}` : `https://security-tracker.debian.org/tracker/${cve}`
			};
		};
		const changes = found.map(
			({ entry, names, security, ids: closedIds }): PackageChange => ({
				title: names.length === 1 ? names[0]! : entry.source!,
				packages: names,
				from: entry.from === null ? null : names.length === 1 ? entry.from : entry.sourceFrom,
				to: names.length === 1 ? entry.to : (entry.sourceTo ?? entry.to),
				security,
				foreign: entry.foreign,
				kernel: isKernel(entry),
				holes: closedIds?.map(holeOf).sort(byDanger) ?? null
			})
		);
		const worst = ({ holes }: PackageChange): ClosedHole => holes?.[0] ?? { id: '', score: holes ? -3 : -2, exploited: false, url: '' };
		changes.sort((a, b) => byDanger(worst(a), worst(b)) || a.title.localeCompare(b.title));
		return { value: { state: 'ready', changes, missing, exploitedKnown: ids.length === 0 || exploited !== null, offline: !complete }, complete };
	}

	function start(key: string, input: Work) {
		if (running.has(key)) return;
		running.add(key);
		// One container after the other. They share many packages, so the later ones are quick.
		queue = queue
			.then(async () => {
				const { value, complete } = await work(input);
				results.set(key, { value, until: Date.now() + (complete ? RESULT_TTL : RETRY_AFTER) });
				for (const [old, { until }] of results) if (Date.now() - until > 24 * HOUR) results.delete(old);
				db.prepare("DELETE FROM web_cache WHERE fetched_at < ? AND (key LIKE 'osv:%' OR key LIKE 'score:%')").run(Date.now() - FORGET_AFTER);
			})
			.catch((error: unknown) => {
				console.error(error);
				results.set(key, { value: { state: 'failed' }, until: Date.now() + RETRY_AFTER });
			})
			.finally(() => running.delete(key));
	}

	return {
		/** Answers at once with what is known, and looks up the rest in the background. */
		view({ name, packages, list }: Pick<HelperSystem, 'name' | 'packages' | 'list'>): SecurityInfo {
			if (list === null) return { state: 'outdated' };
			const input: Work = { system: name, packages: list, missing: Math.max(packages - list.length, 0) };
			const key = JSON.stringify(input);
			const known = results.get(key);
			if (!known || Date.now() > known.until) start(key, input);
			return known?.value ?? { state: 'checking' };
		},
		/** For tests: until nothing is being looked up any more */
		settled: () => queue
	};
}

export type Vulnerabilities = ReturnType<typeof createVulnerabilities>;
