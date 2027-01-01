import type { DatabaseSync } from 'node:sqlite';
import { inner, keep, show, type Kept } from '../../i18n/kept.ts';
import type { Texts } from '../../i18n/index.ts';
import type { UpdateInfo } from '../../types.ts';
import type { HelperContainer } from '../helper/source.ts';
import { ownUpdaters, otherSources, packagesOf, plainSystems, type OtherSource } from './known-scripts.ts';
import { parseScript, type ByHand, type Prefix, type ScriptInfo, type Source } from './script-source.ts';
import { highestVersion, isEarly, isUpToDate, shortVersion, stripV } from './script-versions.ts';

const HOUR = 3_600_000;
const SCRIPT_TTL = 24 * HOUR;
/** GitHub allows 60 requests per hour without an account. */
const RELEASE_TTL = 6 * HOUR;
const RETRY_AFTER = HOUR / 4;

/** A tag can look like v1.2, release-5.3.2_v2.1.3 or @papra/app@26.8.0, but it always has a number. */
const TAG = /^(?=.*\d)[\w@][\w.@/+-]{0,80}$/;
/** The start of a commit, for projects without versions */
const COMMIT = /^[0-9a-f]{7}/;
const isTag = (value: unknown): value is string => typeof value === 'string' && TAG.test(value) && !value.startsWith('untagged-');

/** Remembered for a while, so the reason has no language yet. */
export type KeptInfo =
	| Exclude<UpdateInfo, { state: 'unknown' }>
	| { state: 'unknown'; reason: Kept; byHand?: Extract<UpdateInfo, { state: 'unknown' }>['byHand'] }
	/** The app is a package of the system. `installed` is null if the helper is too old to know it. */
	| { state: 'packages'; names: string[]; installed: string | null };
export const showInfo = (info: Exclude<KeptInfo, { state: 'packages' }>): UpdateInfo => (info.state === 'unknown' ? { ...info, reason: show(info.reason) } : info);

export interface Releases {
	compare(container: HelperContainer): Promise<KeptInfo>;
	/** The project of a community script on GitHub, as far as compare() has found it */
	project(script: string): string | null;
	/** Whether its update can stop because it needs answers, as far as compare() has found it */
	stops(script: string): boolean;
}

const unknown = (why: Exclude<keyof Texts['updates']['reasons'], 'byHand'>): KeptInfo => ({ state: 'unknown', reason: keep((texts) => texts.updates.reasons[why]) });

function judge(installed: string | undefined, latest: string | null): KeptInfo {
	if (!installed) return unknown('noInstalled');
	if (!latest) return unknown('noLatest');
	const [from, to] = [stripV(installed), stripV(latest)];
	return isUpToDate(from, to)
		? { state: 'current', installed: shortVersion(from) }
		: { state: 'available', installed: shortVersion(from), latest: shortVersion(to) };
}

/** An update that did not finish has already written down the new version. Beside it stands the old one. */
const versionOf = ({ versions }: HelperContainer, app: string): string | undefined => versions[`${app}.pending`] ?? versions[app];

function early(container: HelperContainer): KeptInfo | null {
	if (container.error) return unknown('failed');
	if (container.retired) return unknown('retired');
	return /^[\w.-]{1,80}$/.test(container.script) && !container.script.includes('..')
		? null
		: unknown('cannotCompare');
}

/** The update command does nothing here. If the versions are known, they are shown anyway. */
function byHand(how: ByHand, versions: KeptInfo | null): KeptInfo {
	const reason = keep((texts) => texts.updates.reasons.byHand[how]);
	if (versions?.state === 'available') {
		const { installed, latest } = versions;
		return { state: 'unknown', byHand: 'available', reason: keep((texts) => texts.updates.reasons.byHand.waiting(installed, latest, inner(reason))) };
	}
	if (versions?.state === 'current') {
		const { installed } = versions;
		return { state: 'unknown', byHand: 'current', reason: keep((texts) => texts.updates.reasons.byHand.current(installed, inner(reason))) };
	}
	return { state: 'unknown', byHand: 'unknown', reason };
}

const prefixFor = (prefix: Prefix, installed: string): string => {
	if (typeof prefix === 'string') return prefix;
	const parts = installed.split('.');
	return `${(prefix.same === 'major' ? parts.slice(0, 1) : parts.slice(0, 2)).join('.')}.`;
};

/** The names a script may have today. The update command looks for them in the same order. */
function addressesOf(script: string): string[] {
	const names = new Set([script, script.replace(/^alpine-/, ''), script.replace(/-v\d+$/, ''), script === 'pbs' ? 'proxmox-backup-server' : script]);
	return [
		...[...names].filter(Boolean).map((name) => `ProxmoxVE/main/ct/${name}.sh`),
		// New scripts start here and move to the other project later.
		`DevScripts/main/ct/${script}.sh`
	];
}

const isAlpine = ({ os, script }: Pick<HelperContainer, 'os' | 'script'>) => (os ? os === 'alpine' : script.startsWith('alpine-'));
const scriptKey = (address: string, alpine: boolean) => `source:${alpine ? 'alpine:' : ''}${address}`;

const gitHubHeaders = 'application/vnd.github+json, application/json, text/plain, */*';

export function createReleases(db: DatabaseSync, load: typeof fetch = fetch): Releases {
	/** Keeps requests that failed from being repeated all the time */
	const failed = new Map<string, number>();
	const running = new Map<string, Promise<string | null>>();
	// Kept in another form before v1.4.2, and nothing else would ever delete it.
	db.exec("DELETE FROM web_cache WHERE key LIKE 'script:%' OR key LIKE 'release:%'");

	// No cookies, no account, and a name that says nothing about the user.
	const ask = (url: string, options: { accept?: string; redirect?: 'manual' } = {}) =>
		load(url, {
			headers: { 'user-agent': 'update-check', accept: options.accept ?? gitHubHeaders },
			...(options.redirect ? { redirect: options.redirect } : {}),
			signal: AbortSignal.timeout(20_000)
		});

	/** The website of GitHub still names the latest release when its API has had enough of this address. */
	async function askWebsite(url: string): Promise<string | null> {
		const repo = /^https:\/\/api\.github\.com\/repos\/([\w.-]+\/[\w.-]+)\/releases\/latest$/.exec(url)?.[1];
		if (!repo) return null;
		const { headers } = await ask(`https://github.com/${repo}/releases/latest`, { redirect: 'manual' });
		const tag = /\/releases\/tag\/([^?#]+)$/.exec(headers.get('location') ?? '')?.[1];
		return tag ? JSON.stringify({ tag_name: decodeURIComponent(tag) }) : null;
	}

	async function request(key: string, url: string, read: (body: string) => unknown, accept?: string): Promise<string | null> {
		try {
			const response = await ask(url, accept ? { accept } : {});
			let body: string | null = null;
			if (response.ok) body = await response.text();
			else if (response.status === 403 || response.status === 429) body = await askWebsite(url);
			// A script or release that does not exist is an answer too.
			if (body === null && response.status !== 404) throw new Error(String(response.status));
			const value = JSON.stringify((body === null ? null : read(body)) ?? null);
			db.prepare('INSERT OR REPLACE INTO web_cache (key, value, fetched_at) VALUES (?, ?, ?)').run(key, value, Date.now());
			return value;
		} catch {
			failed.set(key, Date.now());
			return null;
		}
	}
	/** From the cache or the web. undefined if nobody has answered. */
	async function cached<T>(key: string, ttl: number, url: string, read: (body: string) => T | null, accept?: string): Promise<T | null | undefined> {
		const row = db.prepare('SELECT value, fetched_at FROM web_cache WHERE key = ?').get(key) as
			| { value: string; fetched_at: number }
			| undefined;
		if (row && Date.now() - row.fetched_at < ttl) return JSON.parse(row.value) as T | null;
		if (Date.now() - (failed.get(key) ?? 0) < RETRY_AFTER) return undefined;
		// Several containers of the same kind share one request.
		const current = running.get(key) ?? request(key, url, read, accept).finally(() => running.delete(key));
		running.set(key, current);
		const value = await current;
		return value === null ? undefined : (JSON.parse(value) as T | null);
	}

	/** `variant` if the same address is read in more than one way */
	const tagAt = async (url: string, read: (body: string) => unknown, variant = ''): Promise<string | null> =>
		(await cached(`version:${url}${variant}`, RELEASE_TTL, url, (body) => {
			const tag = read(body);
			return isTag(tag) ? tag : null;
		})) ?? null;
	const tagsAt = (url: string, prefix: string, read: (answer: unknown) => string[], variant = '') =>
		tagAt(url, (body) => highestVersion(read(JSON.parse(body)).filter((tag) => isTag(tag) && tag.startsWith(prefix))), variant);

	/** The newest version that the script would install */
	async function latestOf(source: Source, installed: string): Promise<string | null> {
		const { repo } = source;
		const api = `https://api.github.com/repos/${repo}`;
		if (source.kind === 'branch') {
			const url = `${api}/commits/${encodeURIComponent(source.branch)}`;
			return (await cached(`version:${url}`, RELEASE_TTL, url, (body) => COMMIT.exec(body)?.[0] ?? null, 'application/vnd.github.sha')) ?? null;
		}
		const prefix = prefixFor(source.prefix, installed);
		if (source.kind === 'tag') {
			if (!prefix) {
				return tagAt(`${api}/tags?per_page=30`, (body) => (JSON.parse(body) as { name: string }[]).map(({ name }) => name).find((name) => !isEarly(name)));
			}
			return tagsAt(`${api}/git/matching-refs/tags/${encodeURIComponent(prefix)}`, prefix, (answer) =>
				(answer as { ref: string }[]).map(({ ref }) => ref.replace('refs/tags/', '')).filter((name) => !isEarly(name))
			);
		}
		if (source.pinned) return source.pinned;
		const project = {
			github: api,
			gitlab: `https://${source.host}/api/v4/projects/${encodeURIComponent(repo)}`,
			codeberg: `https://codeberg.org/api/v1/repos/${repo}`
		}[source.forge];
		if (!source.early) {
			const latest = await tagAt(`${project}/releases/${source.forge === 'gitlab' ? 'permalink/latest' : 'latest'}`, (body) => (JSON.parse(body) as { tag_name?: unknown }).tag_name);
			if (!latest || latest.startsWith(prefix)) return latest;
		}
		// The latest release belongs to something else, or only early ones exist.
		return tagsAt(`${project}/releases?per_page=100`, prefix, (answer) =>
			(answer as { tag_name: string; draft?: boolean; prerelease?: boolean; upcoming_release?: boolean }[])
				.filter((release) => !release.draft && (source.early || (!release.prerelease && !release.upcoming_release)))
				.map((release) => release.tag_name),
			`#${prefix}${source.early ? '#early' : ''}`
		);
	}

	async function compareSources(container: HelperContainer, sources: Source[]): Promise<KeptInfo> {
		const installed = versionOf(container, sources[0]!.app);
		if (!installed) return unknown('noInstalled');
		const found = await Promise.all(sources.map((source) => latestOf(source, installed)));
		// Some scripts keep an old major version up to date in its own way.
		const major = (version: string | null) => version && parseInt(shortVersion(version), 10);
		const latest = found.find((version) => major(version) === major(installed)) ?? found[0]!;
		if (sources[0]!.kind !== 'branch') return judge(installed, latest);
		if (!latest) return unknown('noLatest');
		return installed === latest ? { state: 'current', installed } : { state: 'available', installed, latest };
	}

	async function compareOthers(container: HelperContainer, parts: OtherSource[]): Promise<KeptInfo> {
		const results = await Promise.all(
			parts.map(async ({ app, part, url, read }): Promise<KeptInfo> => {
				const installed = versionOf(container, app);
				if (!installed || !/^v?\d/.test(installed)) return unknown('noInstalled');
				const info = judge(installed, await tagAt(url(installed), read));
				return part && info.state === 'available' ? { ...info, installed: `${part} ${info.installed}` } : info;
			})
		);
		return results.find(({ state }) => state === 'available') ?? results.find(({ state }) => state === 'unknown') ?? results[0]!;
	}

	/** What the script says about its updates. null: there is no such script. undefined: nobody has answered. */
	async function readScript(container: HelperContainer): Promise<ScriptInfo | null | undefined> {
		const alpine = isAlpine(container);
		for (const address of addressesOf(container.script)) {
			const name = address.split('/').at(-1)!.replace(/\.sh$/, '');
			const info = await cached(scriptKey(address, alpine), SCRIPT_TTL, `https://raw.githubusercontent.com/community-scripts/${address}`, (body) => parseScript(name, body, alpine));
			if (info !== null) return info;
		}
		return null;
	}

	/** What is already known about a script, without asking anyone */
	const knownScripts = (script: string): ScriptInfo[] =>
		[false, true].flatMap((alpine) =>
			addressesOf(script).flatMap((address) => {
				const row = db.prepare('SELECT value FROM web_cache WHERE key = ?').get(scriptKey(address, alpine)) as { value: string } | undefined;
				return (row && (JSON.parse(row.value) as ScriptInfo | null)) ?? [];
			})
		);

	return {
		project(script) {
			const other = otherSources.get(script);
			if (other) return other[0]!.repo ?? null;
			const source = knownScripts(script).flatMap(({ sources }) => sources)[0];
			return !source || (source.kind === 'release' && source.forge !== 'github') ? null : source.repo;
		},
		stops: (script) => knownScripts(script).some(({ stops }) => stops),
		async compare(container) {
			const reason = early(container);
			if (reason) return reason;
			if (plainSystems.has(container.script)) return unknown('plainSystem');
			const others = otherSources.get(container.script);
			if (others && !ownUpdaters.has(container.script)) return compareOthers(container, others);
			const script = await readScript(container);
			if (script === undefined) return unknown('gitHub');
			if (!script) return unknown('cannotCompare');
			if (script.byHand) return byHand(script.byHand, others ? await compareOthers(container, others) : null);
			if (others) return compareOthers(container, others);
			if (script.sources.length > 0) return compareSources(container, script.sources);
			const names = packagesOf(container.script);
			if (!container.packages) return { state: 'packages', names, installed: null };
			const name = names.find((entry) => container.packages![entry]);
			return name ? { state: 'packages', names: [name], installed: container.packages[name]! } : unknown('cannotCompare');
		}
	};
}

export function createDemoReleases(latest: Record<string, string>, projects: Record<string, string> = {}): Releases {
	return {
		project: (script) => projects[script] ?? null,
		// As its demo update ends
		stops: (script) => script === 'nginxproxymanager',
		compare: async (container) => {
			const reason = early(container);
			if (reason) return reason;
			const installed = container.versions[container.script];
			const info = installed ? judge(installed, latest[container.script] ?? null) : unknown('cannotCompare');
			return container.script === 'adguard' ? byHand('web', info) : info;
		}
	};
}
