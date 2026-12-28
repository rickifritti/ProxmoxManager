import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { t } from '../../i18n/index.ts';
import { keep, show, type Kept } from '../../i18n/kept.ts';
import type { SelfRun, SelfStep, SelfUpdateView } from '../../types.ts';
import { compareVersions, finalOf, isBeta, isVersion } from '../../version.ts';
import { getSetting, setSetting } from '../db/settings.ts';
import { Refused } from './power.ts';

const DAY = 86_400;
const HOUR = 3600;
/** The system service starts within moments. After this long, it will not come any more. */
const START_LIMIT = 60;
/** Longer than any step takes. After that, the update was cut off. */
const STEP_LIMIT = 15 * 60;
const CACHE_KEY = 'self:releases';
const LATER_KEY = 'self_update_later';
const steps: SelfStep[] = ['download', 'backup', 'restart', 'verify', 'back'];

interface Release {
	version: string;
	notes: string;
	/** Checksum of its helper. null if it could not be loaded. */
	helperBuild: string | null;
}

/** Newest first, with the betas. Drafts and anything with an odd name are left out. */
export function readReleases(body: string): Release[] {
	const list = JSON.parse(body) as unknown;
	if (!Array.isArray(list)) throw new Error('Not a list');
	return (list as { tag_name?: unknown; body?: unknown; draft?: unknown; prerelease?: unknown }[])
		.map((entry) => ({ ...entry, version: typeof entry.tag_name === 'string' ? entry.tag_name.replace(/^v/, '') : '' }))
		// Only its name makes a release a beta, so a wrong mark on GitHub cannot hide one.
		.filter(({ version, draft, prerelease }) => isVersion(version) && !draft && (!prerelease || isBeta(version)))
		.map(({ version, body }) => ({ version, notes: typeof body === 'string' ? body.slice(0, 50_000) : '', helperBuild: null }))
		.sort((a, b) => compareVersions(b.version, a.version));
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
	/** Whether betas are offered too */
	setBeta(on: boolean): void;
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
	/** Its existence makes the system service take betas too. The content does not matter. */
	betaFile: string;
	/** Written by the system service */
	statusFile: string;
	unitFile: string;
	load?: typeof fetch;
	now?: () => number;
}

/** What deploy/container/update.mjs writes. Its message is only there if the update failed. */
type Status = Partial<Omit<SelfRun, 'message'>> & { message?: Kept };

const isActive = (run: SelfRun | null) => run?.state === 'waiting' || run?.state === 'running';

/**
 * The app has no rights to replace itself. It only asks a system service for
 * it, which always takes the latest release. All it can choose is whether
 * that may be a beta.
 */
export function createSelfUpdate({ db, version, helperBuild, repo, requestFile, betaFile, statusFile, unitFile, load = fetch, now = () => Math.floor(Date.now() / 1000) }: SelfUpdateDeps): SelfUpdate {
	let failedAt = 0;
	let askedAt = 0;
	let checking: Promise<Kept | null> | undefined;
	const cached = () => {
		const row = db.prepare('SELECT value, fetched_at FROM web_cache WHERE key = ?').get(CACHE_KEY) as { value: string; fetched_at: number } | undefined;
		return row && { releases: JSON.parse(row.value) as Release[], at: Math.floor(row.fetched_at / 1000) };
	};
	const isNewer = (release: Release) => compareVersions(release.version, version) > 0;
	const takesBetas = () => existsSync(betaFile);
	function newer(): Release[] {
		const found = (cached()?.releases ?? []).filter(isNewer);
		const finals = new Set(found.map((release) => release.version).filter((name) => !isBeta(name)));
		// The notes of a final version also cover its betas.
		return found.filter(({ version: name }) => !isBeta(name) || (takesBetas() && !finals.has(finalOf(name))));
	}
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
			const response = await load(`https://api.github.com/repos/${repo}/releases?per_page=50`, {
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
		let status: Status | null = null;
		try {
			status = JSON.parse(readFileSync(statusFile, 'utf8')) as Status;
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
		if (status.state === 'failed') return failed(status.message ? show(status.message) : t().version.problems.unknown, at, step, to);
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
			return { version, beta: takesBetas(), newer: withHelper(found), later: found[0]?.version === getSetting(db, LATER_KEY), checkedAt: cached()?.at ?? null, canStart: existsSync(unitFile), run: currentRun() };
		},
		postpone() {
			const latest = newer()[0];
			if (latest) setSetting(db, LATER_KEY, latest.version);
		},
		setBeta(on) {
			if (on) writeFileSync(betaFile, '');
			else rmSync(betaFile, { force: true });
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
		version: '1.2.0-beta.1',
		helper: false,
		notes: `### English

#### New

- **Overview:** Shows how much power the hosts use.

### Deutsch

#### Neu

- **Übersicht:** Zeigt, wie viel Strom die Hosts verbrauchen.`
	},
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
	let version = installed;
	let update: { to: string; startedAt: number } | null = null;
	let later: string | null = null;
	let beta = false;
	let checkedAt = Math.floor(Date.now() / 1000) - 3 * HOUR;
	const newer = () => demoNotes.filter((release) => compareVersions(release.version, version) > 0 && (beta || !isBeta(release.version)));
	function run(): SelfRun | null {
		if (!update) return null;
		const passed = (Date.now() - update.startedAt) / 1000;
		const [, state, step] = demoSteps.findLast(([from]) => passed >= from)!;
		if (state === 'done') version = update.to;
		return { state, step, to: state === 'waiting' ? null : update.to, message: null, at: Math.floor(update.startedAt / 1000) };
	}
	return {
		check: async () => {
			checkedAt = Math.floor(Date.now() / 1000);
			return null;
		},
		view: () => {
			// First, because it may change the version.
			const current = run();
			const found = newer();
			return { version, beta, newer: found, later: found[0]?.version === later, checkedAt, canStart: true, run: current };
		},
		postpone: () => void (later = newer()[0]?.version ?? null),
		setBeta: (on) => void (beta = on),
		start: () => {
			if (isActive(run())) throw new Refused(keep((x) => x.version.refused.running));
			const [latest] = newer();
			if (!latest) throw new Refused(keep((x) => x.version.refused.nothingNew));
			update = { to: latest.version, startedAt: Date.now() };
		}
	};
}
