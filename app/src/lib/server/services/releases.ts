import type { DatabaseSync } from 'node:sqlite';
import { keep, show, type Kept } from '../../i18n/kept.ts';
import type { Texts } from '../../i18n/index.ts';
import type { UpdateInfo } from '../../types.ts';
import type { HelperContainer } from '../helper/source.ts';

const HOUR = 3_600_000;
const SCRIPT_TTL = 24 * HOUR;
/** GitHub allows 60 requests per hour without an account. */
const RELEASE_TTL = 6 * HOUR;
const RETRY_AFTER = HOUR / 4;

/** Where a community script gets new versions from */
export interface ReleaseSource {
	/** Name of the version file in the container */
	app: string;
	repo: string;
	/** Fixed by the script, so the latest release does not matter */
	pinned: string | null;
}

const VERSION = /^[a-z]{0,2}\d[\w.+-]{0,60}$/i;
const clean = (version: string) => version.replace(/^v/i, '');

/** Reads the line `check_for_gh_release "app" "owner/repo" ["version"]` of a script. */
export function parseScript(script: string): ReleaseSource | null {
	const line = /^[^#\n]*?check_for_gh_release +"([^"\n]+)" +"([\w.-]+\/[\w.-]+)"(?: +"([^"\n]*)")?/m.exec(script);
	const [, app, repo, version] = line ?? [];
	if (!app || !repo) return null;
	const file = app.toLowerCase().replaceAll(' ', '');
	if (!version) return { app: file, repo, pinned: null };
	const variable = /^\$\{?(\w+)\}?$/.exec(version)?.[1];
	const value = variable
		? new RegExp(`^\\s*(?:local +)?${variable}="?([\\w.+-]+)"?\\s*$`, 'm').exec(script)?.[1]
		: version;
	// Something is fixed here, but it cannot be read. Better unknown than wrong.
	return value && VERSION.test(value) ? { app: file, repo, pinned: clean(value) } : null;
}

function highest(body: string, pattern: RegExp): string | null {
	const versions = [...body.matchAll(pattern)].map((match) => match[1]!);
	return versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1) ?? null;
}

interface OtherSource {
	/** Name of the version the helper reports */
	app: string;
	/** Where the update command of the script gets its version from */
	url: (installed: string) => string;
	read: (body: string) => unknown;
	/** The project on GitHub, which publishes its security advisories there */
	repo?: string;
}

/** Scripts that do not update from GitHub releases, by the name of the script */
const otherSources = new Map<string, OtherSource>([
	['n8n', {
		app: 'n8n',
		repo: 'n8n-io/n8n',
		url: () => 'https://registry.npmjs.org/n8n/latest',
		read: (body) => (JSON.parse(body) as { version?: unknown }).version
	}],
	// Its script also checks GitHub, but only for the Ollama that may come with it.
	['openwebui', {
		app: 'open-webui',
		repo: 'open-webui/open-webui',
		url: () => 'https://pypi.org/pypi/open-webui/json',
		read: (body) => (JSON.parse(body) as { info?: { version?: unknown } }).info?.version
	}],
	['apache-tika', {
		app: 'apache-tika',
		url: () => 'https://dlcdn.apache.org/tika/',
		read: (body) => highest(body, /href="(\d+\.\d+\.\d+)\/"/g)
	}],
	// Every major version has its own package source, and an update never leaves it.
	['openproject', {
		app: 'openproject',
		repo: 'opf/openproject',
		url: (installed) =>
			`https://packages.openproject.com/srv/deb/opf/openproject/stable/${parseInt(installed, 10)}/debian/dists/12/main/binary-amd64/Packages`,
		read: (body) => highest(body, /^Version: (\d+\.\d+\.\d+)-/gm)
	}]
]);

const versionJson = (value: unknown) =>
	JSON.stringify(typeof value === 'string' && VERSION.test(value) ? clean(value) : null);

/** Remembered for a while, so the reason has no language yet. */
export type KeptInfo = Exclude<UpdateInfo, { state: 'unknown' }> | { state: 'unknown'; reason: Kept };
export const showInfo = (info: KeptInfo): UpdateInfo => (info.state === 'unknown' ? { ...info, reason: show(info.reason) } : info);

export interface Releases {
	compare(container: HelperContainer): Promise<KeptInfo>;
	/** The project of a community script on GitHub, as far as compare() has found it */
	project(script: string): string | null;
}

const unknown = (why: keyof Texts['updates']['reasons']): KeptInfo => ({ state: 'unknown', reason: keep((texts) => texts.updates.reasons[why]) });

function judge(installed: string | undefined, latest: string | null): KeptInfo {
	if (!installed) return unknown('noInstalled');
	if (!latest) return unknown('noLatest');
	return clean(installed) === latest
		? { state: 'current', installed: clean(installed) }
		: { state: 'available', installed: clean(installed), latest };
}

function early(container: HelperContainer): KeptInfo | null {
	if (container.error) return unknown('failed');
	if (container.retired) return unknown('retired');
	return /^[\w.-]{1,80}$/.test(container.script) && !container.script.includes('..')
		? null
		: unknown('cannotCompare');
}

export function createReleases(db: DatabaseSync, load: typeof fetch = fetch): Releases {
	/** Keeps requests that failed from being repeated all the time */
	const failed = new Map<string, number>();
	const running = new Map<string, Promise<string | null>>();

	async function request(key: string, url: string, read: (body: string) => string): Promise<string | null> {
		try {
			// No cookies, no account, and a name that says nothing about the user.
			const response = await load(url, {
				headers: { 'user-agent': 'update-check', accept: 'application/vnd.github+json, application/json, text/plain, */*' },
				signal: AbortSignal.timeout(10_000)
			});
			// A script or release that does not exist is an answer too.
			if (!response.ok && response.status !== 404) throw new Error(String(response.status));
			const value = response.ok ? read(await response.text()) : 'null';
			db.prepare('INSERT OR REPLACE INTO web_cache (key, value, fetched_at) VALUES (?, ?, ?)').run(key, value, Date.now());
			return value;
		} catch {
			failed.set(key, Date.now());
			return null;
		}
	}
	/** JSON from the cache or the web. null if there is none. */
	async function cachedJson(key: string, ttl: number, url: string, read: (body: string) => string): Promise<string | null> {
		const row = db.prepare('SELECT value, fetched_at FROM web_cache WHERE key = ?').get(key) as
			| { value: string; fetched_at: number }
			| undefined;
		if (row && Date.now() - row.fetched_at < ttl) return row.value;
		if (Date.now() - (failed.get(key) ?? 0) < RETRY_AFTER) return null;
		// Several containers of the same kind share one request.
		const current = running.get(key) ?? request(key, url, read).finally(() => running.delete(key));
		running.set(key, current);
		return current;
	}

	return {
		project(script) {
			const other = otherSources.get(script);
			if (other) return other.repo ?? null;
			const row = db.prepare('SELECT value FROM web_cache WHERE key = ?').get(`script:${script}`) as { value: string } | undefined;
			return row ? ((JSON.parse(row.value) as ReleaseSource | null)?.repo ?? null) : null;
		},
		async compare(container) {
			const reason = early(container);
			if (reason) return reason;
			const other = otherSources.get(container.script);
			if (other) {
				const installed = container.versions[other.app];
				if (!installed || !/^\d/.test(installed)) return judge(undefined, null);
				const url = other.url(installed);
				const latest = await cachedJson(`version:${url}`, RELEASE_TTL, url, (body) => versionJson(other.read(body)));
				return judge(installed, latest === null ? null : (JSON.parse(latest) as string | null));
			}
			const script = await cachedJson(
				`script:${container.script}`,
				SCRIPT_TTL,
				`https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/${container.script}.sh`,
				(body) => JSON.stringify(parseScript(body))
			);
			if (script === null) return unknown('gitHub');
			const source = JSON.parse(script) as ReleaseSource | null;
			if (!source) return unknown('cannotCompare');
			const installed = container.versions[source.app];
			if (source.pinned || !installed) return judge(installed, source.pinned);
			const release = await cachedJson(
				`release:${source.repo}`,
				RELEASE_TTL,
				`https://api.github.com/repos/${source.repo}/releases/latest`,
				(body) => versionJson((JSON.parse(body) as { tag_name?: unknown }).tag_name)
			);
			return judge(installed, release === null ? null : (JSON.parse(release) as string | null));
		}
	};
}

export function createDemoReleases(latest: Record<string, string>, projects: Record<string, string> = {}): Releases {
	return {
		project: (script) => projects[script] ?? null,
		compare: async (container) =>
			early(container) ??
			(container.versions[container.script]
				? judge(container.versions[container.script], latest[container.script] ?? null)
				: unknown('cannotCompare'))
	};
}
