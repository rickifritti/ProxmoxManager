import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { t } from '../../i18n/index.ts';
import { keep, show, type Kept } from '../../i18n/kept.ts';
import type { SelfRun, SelfStep, SelfUpdateView } from '../../types.ts';
import { getSetting, setSetting } from '../db/settings.ts';
import { recogniser } from '../recognise.ts';
import { Refused } from './power.ts';

const DAY = 86_400;
const HOUR = 3600;
/** The system service starts within moments. After this long, it will not come any more. */
const START_LIMIT = 60;
/** Longer than any step takes. After that, the update was cut off. */
const STEP_LIMIT = 15 * 60;
const CACHE_KEY = 'self:releases';
const LATER_KEY = 'self_update_later';
const VERSION = /^v?(\d+)\.(\d+)\.(\d+)$/;
const steps: SelfStep[] = ['download', 'backup', 'restart', 'verify', 'back'];

interface Release {
	version: string;
	notes: string;
	/** Checksum of its helper. null if it could not be loaded. */
	helperBuild: string | null;
}

function compare(a: string, b: string): number {
	const [x, y] = [a, b].map((version) => VERSION.exec(version)!.slice(1).map(Number));
	const at = x!.findIndex((part, index) => part !== y![index]);
	return at < 0 ? 0 : x![at]! - y![at]!;
}

/** Newest first. Drafts, test versions and anything with an odd name are left out. */
export function readReleases(body: string): Release[] {
	const list = JSON.parse(body) as unknown;
	if (!Array.isArray(list)) throw new Error('Not a list');
	return (list as { tag_name?: unknown; body?: unknown; draft?: unknown; prerelease?: unknown }[])
		.filter((entry) => typeof entry.tag_name === 'string' && VERSION.test(entry.tag_name) && !entry.draft && !entry.prerelease)
		.map((entry) => ({ version: String(entry.tag_name).replace(/^v/, ''), notes: typeof entry.body === 'string' ? entry.body.slice(0, 50_000) : '', helperBuild: null }))
		.sort((a, b) => compare(b.version, a.version));
}

/** The project this release came from. The file lies next to the app. */
export function readRepo(dir = process.cwd()): string {
	try {
		const repo = readFileSync(resolve(dir, 'REPO'), 'utf8').trim();
		if (/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repo)) return repo;
	} catch {
		// Built by hand
	}
	return 'rickifritti/ProxmoxManager';
}

export interface SelfUpdate {
	/** Asks GitHub if the last answer is a day old. Returns the problem, or null. */
	check(force?: boolean): Promise<Kept | null>;
	view(): SelfUpdateView;
	/** Hides the banner until the next version. */
	postpone(): void;
	/** Throws Refused. */
	start(): void;
}

export interface SelfUpdateDeps {
	db: DatabaseSync;
	version: string;
	/** Checksum of the helper that belongs to this version. null if no helper is set up. */
	helperBuild: string | null;
	repo: string;
	/** Its existence makes the system service start. The content does not matter. */
	requestFile: string;
	/** Written by the system service */
	statusFile: string;
	unitFile: string;
	load?: typeof fetch;
	now?: () => number;
}

const recognise = recogniser('version', 'container');
/** What the system service wrote about a failed update, in the language of the reader */
function containerText(message: string): string {
	const found = recognise(message);
	if (typeof found === 'string') return found;
	// The cause can be one of its own texts too.
	return show({ ...found, values: found.values?.map((value) => (typeof value === 'string' ? recognise(value) : value)) });
}

const isActive = (run: SelfRun | null) => run?.state === 'waiting' || run?.state === 'running';

/**
 * The app has no rights to replace itself. It only asks a system service for
 * it, which always takes the latest release.
 */
export function createSelfUpdate({ db, version, helperBuild, repo, requestFile, statusFile, unitFile, load = fetch, now = () => Math.floor(Date.now() / 1000) }: SelfUpdateDeps): SelfUpdate {
	let failedAt = 0;
	let askedAt = 0;
	let checking: Promise<Kept | null> | undefined;
	const cached = () => {
		const row = db.prepare('SELECT value, fetched_at FROM web_cache WHERE key = ?').get(CACHE_KEY) as { value: string; fetched_at: number } | undefined;
		return row && { releases: JSON.parse(row.value) as Release[], at: Math.floor(row.fetched_at / 1000) };
	};
	const isNewer = (release: Release) => compare(release.version, version) > 0;
	const newer = () => (cached()?.releases ?? []).filter(isNewer);
	/** Marks the versions whose helper differs from the one before. What is unknown gets no mark. */
	function withHelper(releases: Release[]): SelfUpdateView['newer'] {
		let before = helperBuild;
		return releases
			.toReversed()
			.map(({ version: name, notes, helperBuild: build }) => {
				const helper = before !== null && build !== null && build !== before;
				if (before !== null) before = build ?? before;
				return { version: name, notes, helper };
			})
			.reverse();
	}
	async function loadHelperBuild({ version: name }: Release): Promise<string | null> {
		const known = cached()?.releases.find((release) => release.version === name)?.helperBuild;
		if (known) return known;
		try {
			const response = await load(`https://github.com/${repo}/releases/download/v${name}/helper.sha256`, {
				headers: { 'user-agent': 'update-check' },
				signal: AbortSignal.timeout(10_000)
			});
			const build = response.ok ? (await response.text()).trim() : '';
			return /^[0-9a-f]{64}$/.test(build) ? build : null;
		} catch {
			return null;
		}
	}

	async function ask(): Promise<Kept | null> {
		try {
			const response = await load(`https://api.github.com/repos/${repo}/releases?per_page=20`, {
				headers: { 'user-agent': 'update-check', accept: 'application/vnd.github+json' },
				signal: AbortSignal.timeout(10_000)
			});
			if (!response.ok) throw new Error(String(response.status));
			const found = readReleases(await response.text());
			const releases = await Promise.all(found.map(async (release) => (isNewer(release) ? { ...release, helperBuild: await loadHelperBuild(release) } : release)));
			db.prepare('INSERT OR REPLACE INTO web_cache (key, value, fetched_at) VALUES (?, ?, ?)').run(CACHE_KEY, JSON.stringify(releases), now() * 1000);
			return null;
		} catch {
			failedAt = now();
			return keep((x) => x.version.refused.github);
		}
	}

	const failed = (message: string, at: number, step: SelfStep = 'download', to: string | null = null): SelfRun => ({ state: 'failed', step, to, message, at });
	function currentRun(): SelfRun | null {
		const requested = statSync(requestFile, { throwIfNoEntry: false });
		const since = requested ? Math.floor(requested.mtimeMs / 1000) : askedAt;
		let status: Partial<SelfRun> | null = null;
		try {
			status = JSON.parse(readFileSync(statusFile, 'utf8')) as Partial<SelfRun>;
		} catch {
			// There has been no update since the container started.
		}
		if (requested || !status) {
			if (!since) return null;
			return now() - since > START_LIMIT
				? failed(t().version.problems.notStarted, since)
				: { state: 'waiting', step: 'download', to: null, message: null, at: since };
		}
		const at = Number(status.at) || 0;
		const step = steps.find((name) => name === status.step) ?? 'download';
		const to = typeof status.to === 'string' ? status.to : null;
		if (status.state === 'running' && now() - at > STEP_LIMIT) return failed(t().version.problems.interrupted, at, step, to);
		if (status.state === 'failed') return failed(status.message ? containerText(String(status.message)) : t().version.problems.unknown, at, step, to);
		return { state: status.state === 'done' ? 'done' : 'running', step, to, message: null, at };
	}

	return {
		async check(force = false) {
			const age = now() - (cached()?.at ?? 0);
			// Pressing the button again and again must not use up what GitHub allows.
			if (age < (force ? 30 : DAY) || (!force && now() - failedAt < HOUR)) return null;
			checking ??= ask().finally(() => (checking = undefined));
			return checking;
		},
		view() {
			const found = newer();
			return { version, newer: withHelper(found), later: found[0]?.version === getSetting(db, LATER_KEY), checkedAt: cached()?.at ?? null, canStart: existsSync(unitFile), run: currentRun() };
		},
		postpone() {
			const latest = newer()[0];
			if (latest) setSetting(db, LATER_KEY, latest.version);
		},
		start() {
			if (!existsSync(unitFile)) throw new Refused(keep((x) => x.version.refused.onlyConsole));
			if (newer().length === 0) throw new Refused(keep((x) => x.version.refused.nothingNew));
			if (isActive(currentRun())) throw new Refused(keep((x) => x.version.refused.running));
			askedAt = now();
			// A new file, so that its age counts from now.
			rmSync(requestFile, { force: true });
			writeFileSync(requestFile, '');
		}
	};
}

const demoNotes = [
	{
		version: '1.1.0',
		helper: true,
		notes: `### English

#### New

- **Storage:** Now also shows which service grows fastest.
- **Search:** Finds containers by their IP too.

#### Fixed

- Long names no longer run out of the card on the iPhone.

### Deutsch

#### Neu

- **Speicher:** Zeigt jetzt auch, welcher Dienst am schnellsten wächst.
- **Suche:** Findet Container auch über ihre IP.

#### Behoben

- Lange Namen laufen auf dem iPhone nicht mehr aus der Karte.`
	},
	{
		version: '1.0.1',
		helper: false,
		notes: `### English

#### Fixed

- The overview reloads by itself again after the Mac wakes up.

### Deutsch

#### Behoben

- Die Übersicht lädt nach dem Aufwachen des Macs wieder von selbst.`
	}
];
/** Seconds from the start until each step begins */
const demoSteps: [number, SelfRun['state'], SelfStep][] = [[0, 'waiting', 'download'], [1, 'running', 'download'], [4, 'running', 'backup'], [6, 'running', 'restart'], [9, 'running', 'verify'], [11, 'done', 'verify']];

/** Only pretends: the demo keeps running all the time. */
export function createDemoSelfUpdate(installed: string): SelfUpdate {
	let startedAt: number | null = null;
	let later = false;
	let checkedAt = Math.floor(Date.now() / 1000) - 3 * HOUR;
	const latest = demoNotes[0]!.version;
	const run = (): SelfRun | null => {
		if (startedAt === null) return null;
		const passed = (Date.now() - startedAt) / 1000;
		const [, state, step] = demoSteps.findLast(([from]) => passed >= from)!;
		return { state, step, to: state === 'waiting' ? null : latest, message: null, at: Math.floor(startedAt / 1000) };
	};
	return {
		check: async () => {
			checkedAt = Math.floor(Date.now() / 1000);
			return null;
		},
		view: () => {
			const current = run();
			const done = current?.state === 'done';
			return { version: done ? latest : installed, newer: done ? [] : demoNotes, later, checkedAt, canStart: true, run: current };
		},
		postpone: () => void (later = true),
		start: () => {
			if (run()) throw new Refused(keep((x) => x.version.refused.running));
			startedAt = Date.now();
		}
	};
}
