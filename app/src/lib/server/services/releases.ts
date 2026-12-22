import type { DatabaseSync } from 'node:sqlite';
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

export interface Releases {
	compare(container: HelperContainer): Promise<UpdateInfo>;
}

const unknown = (reason: string): UpdateInfo => ({ state: 'unknown', reason });

function judge(installed: string | undefined, latest: string | null): UpdateInfo {
	if (!installed) return unknown('Die installierte Version ist nicht hinterlegt.');
	if (!latest) return unknown('Die neueste Version ist gerade nicht abrufbar.');
	return clean(installed) === latest
		? { state: 'current', installed: clean(installed) }
		: { state: 'available', installed: clean(installed), latest };
}

const cannotCompare = 'Für diesen Dienst lässt sich die Version nicht vergleichen.';

function early(container: HelperContainer): UpdateInfo | null {
	if (container.error) return unknown('Der Container ließ sich nicht abfragen.');
	if (container.retired) return unknown('Der Update-Befehl nutzt eine abgeschaltete Adresse.');
	return /^[\w.-]{1,80}$/.test(container.script) && !container.script.includes('..')
		? null
		: unknown(cannotCompare);
}

export function createReleases(db: DatabaseSync, load: typeof fetch = fetch): Releases {
	/** Keeps requests that failed from being repeated all the time */
	const failed = new Map<string, number>();
	const running = new Map<string, Promise<string | null>>();

	async function request(key: string, url: string, read: (body: string) => string): Promise<string | null> {
		try {
			// No cookies, no account, and a name that says nothing about the user.
			const response = await load(url, {
				headers: { 'user-agent': 'update-check', accept: 'application/vnd.github+json, text/plain' },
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
		async compare(container) {
			const reason = early(container);
			if (reason) return reason;
			const script = await cachedJson(
				`script:${container.script}`,
				SCRIPT_TTL,
				`https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/${container.script}.sh`,
				(body) => JSON.stringify(parseScript(body))
			);
			if (script === null) return unknown('GitHub ist gerade nicht erreichbar.');
			const source = JSON.parse(script) as ReleaseSource | null;
			if (!source) return unknown(cannotCompare);
			const installed = container.versions[source.app];
			if (source.pinned || !installed) return judge(installed, source.pinned);
			const release = await cachedJson(
				`release:${source.repo}`,
				RELEASE_TTL,
				`https://api.github.com/repos/${source.repo}/releases/latest`,
				(body) => {
					const tag = (JSON.parse(body) as { tag_name?: unknown }).tag_name;
					return JSON.stringify(typeof tag === 'string' && VERSION.test(tag) ? clean(tag) : null);
				}
			);
			return judge(installed, release === null ? null : (JSON.parse(release) as string | null));
		}
	};
}

export function createDemoReleases(latest: Record<string, string>): Releases {
	return {
		compare: async (container) =>
			early(container) ??
			(container.versions[container.script]
				? judge(container.versions[container.script], latest[container.script] ?? null)
				: unknown(cannotCompare))
	};
}
