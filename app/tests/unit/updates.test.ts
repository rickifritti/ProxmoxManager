import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getBackupChoice } from '../../src/lib/server/db/settings.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { createDemoHelper, demoReleases } from '../../src/lib/server/helper/demo.ts';
import { HelperError, type HelperHostSystem, type HelperSource, type HelperSystem } from '../../src/lib/server/helper/source.ts';
import { createDemoSource, type DemoHost, type DemoScenario } from '../../src/lib/server/proxmox/demo.ts';
import { explainJob } from '../../src/lib/server/services/job-text.ts';
import { toService } from '../../src/lib/server/services/health.ts';
import { Refused } from '../../src/lib/server/services/power.ts';
import { createDemoReleases } from '../../src/lib/server/services/releases.ts';
import { backupStorage, createUpdates, type Updates } from '../../src/lib/server/services/updates.ts';
import type { BackupChoice, BackupJob, Guest, StorageInfo } from '../../src/lib/types.ts';

let scenario: DemoScenario;
let db: DatabaseSync;
let host: DemoHost;
let helper: HelperSource;
let updates: Updates;
const nodes = ['pve-1', 'pve-2', 'pve-3'];

beforeEach(async () => {
	scenario = 'healthy';
	db = openDatabase(':memory:');
	host = createDemoSource(() => scenario, 200);
	helper = createDemoHelper(host, () => scenario, 200);
	updates = createUpdates({ helper, releases: createDemoReleases(demoReleases), db, ownVmid: 100, jobsTtl: 0 });
	await updates.sync(nodes);
});

const guest = async (vmid: number): Promise<Guest> =>
	(await host.overview()).guests.find((entry) => entry.vmid === vmid)!;
const options = (choice: BackupChoice, change: Partial<Parameters<Updates['start']>[1]> = {}) => ({
	choice, remember: false, noSnapshot: null, storage: 'backup-nas', checkUrl: 'http://192.168.1.20/', ...change
});
/** Runs an update to its end and returns the job. */
async function run(vmid: number, choice: BackupChoice = 'snapshot', change = {}) {
	const target = await guest(vmid);
	await updates.start(target, options(choice, change));
	return finished(target);
}
async function finished(target: Guest) {
	await vi.waitFor(async () => {
		await updates.sync(nodes);
		expect(updates.active(target)).toBeNull();
	}, 5000);
	return updates.jobsOf(target)[0]!;
}

describe('Update starten', () => {
	it('läuft mit Snapshot durch, und danach geht Zurückrollen', async () => {
		const job = await run(203);
		expect(job).toMatchObject({ state: 'done', verified: 'ok', changes: [{ from: '3.6.1', to: '3.8.0' }], problem: null });
		expect(job.snapshot).toMatch(/^vor-update-\d{8}-\d{4}$/);
		await vi.waitFor(async () => expect(updates.info(await guest(203))).toEqual({ state: 'current', installed: '3.8.0' }));

		const target = await guest(203);
		await updates.rollback(target, job.id, null);
		expect(await finished(target)).toMatchObject({ type: 'rollback', state: 'done', snapshot: job.snapshot });
		expect(updates.jobsOf(target)[1]?.rolledBack).toBe(true);
	});
	it('rollt nur das letzte Update zurück, und das nur einmal', async () => {
		const target = await guest(203);
		const job = await run(203);
		await updates.rollback(target, job.id, null);
		await finished(target);
		const spy = vi.spyOn(helper, 'start');
		await expect(updates.rollback(target, job.id, null)).rejects.toThrow(/nicht mehr zurückrollen/);
		expect(spy).not.toHaveBeenCalled();

		const done = { ...job, rolledBack: false };
		vi.spyOn(helper, 'jobs').mockResolvedValue([{ ...done, id: 'neuer' }, done]);
		await updates.fetchJobs(target.node);
		await expect(updates.rollback(target, job.id, null)).rejects.toThrow(/nicht mehr zurückrollen/);
	});
	it('sperrt den eigenen Container und alles ohne Community Script', async () => {
		const spy = vi.spyOn(helper, 'start');
		const own = { ...(await guest(100)), tags: ['community-script'] };
		await expect(updates.start(own, options('none'))).rejects.toThrow(Refused);
		await expect(updates.rollback(own, 'x', null)).rejects.toThrow(Refused);
		await expect(updates.start(await guest(301), options('none'))).rejects.toThrow(/nicht in VMs/);
		await expect(updates.start(await guest(305), options('none'))).rejects.toThrow(/„community-script“ fehlt/);
		expect(updates.info(own)).toBeNull();
		expect(updates.info(await guest(301))).toBeNull();
		// The tag alone is not enough: the command cannot run inside a VM.
		await expect(updates.start({ ...(await guest(301)), tags: ['community-script'] }, options('none'))).rejects.toThrow(/nicht in VMs/);
		expect(spy).not.toHaveBeenCalled();
	});
	it('prüft die Wahl der Sicherung', async () => {
		const spy = vi.spyOn(helper, 'start');
		const jellyfin = await guest(104);
		await expect(updates.start(jellyfin, options('snapshot', { noSnapshot: 'folder' }))).rejects.toThrow(/Snapshot ist hier nicht möglich/);
		await expect(updates.start(jellyfin, options('backup', { storage: null }))).rejects.toThrow(/keinen Speicher/);
		expect(spy).not.toHaveBeenCalled();
		await updates.start(jellyfin, options('backup', { storage: 'b', noSnapshot: 'folder' }));
		expect(spy.mock.calls[0]?.[1]).toEqual({
			type: 'update', vmid: 104, backup: 'backup', storage: 'b', poolLimit: 85, checkUrl: 'http://192.168.1.20/'
		});
		await finished(jellyfin);
	});
	it('ändert den Standard nur auf Wunsch', async () => {
		expect(getBackupChoice(db, 203)).toBe('snapshot');
		await run(203, 'none');
		expect(getBackupChoice(db, 203)).toBe('snapshot');
		await run(203, 'none', { remember: true });
		expect(getBackupChoice(db, 203)).toBe('none');
	});
	it('gibt nur interne Adressen an den Agent weiter', async () => {
		const spy = vi.spyOn(helper, 'start');
		await run(203, 'none', { checkUrl: 'https://example.org/' });
		expect(spy.mock.calls[0]?.[1]).not.toHaveProperty('checkUrl');
	});
	it('lässt je Host nur ein Update zu', async () => {
		const mealie = await guest(203);
		await updates.start(mealie, options('snapshot'));
		await expect(updates.start(mealie, options('snapshot'))).rejects.toThrow(/läuft bereits ein Update/);
		await expect(updates.start(await guest(205), options('snapshot'))).rejects.toThrow(/läuft bereits ein Update/);
		await finished(mealie);
	});
});

describe('Ergebnisse', () => {
	it.each([
		[102, 'needs_input', 'Manuelles Update nötig'],
		[105, 'failed', 'Das Update ist fehlgeschlagen'],
		[205, 'failed', 'Der Dienst antwortet nicht'],
		[302, 'failed', 'Der Dienst ist gerade gesperrt'],
		[304, 'failed', 'Der Update-Befehl ist veraltet']
	] as const)('%i endet als %s: %s', async (vmid, state, title) => {
		const job = await run(vmid);
		expect(job).toMatchObject({ state, problem: { title } });
		const service = toService(await guest(vmid), undefined);
		expect(updates.attention([service])).toMatchObject([{ tone: 'warn', target: { vmid } }]);
		updates.markSeen(service, job.id);
		expect(updates.attention([service])).toEqual([]);
	});
	it('startet bei vollem Thin-Pool nicht', async () => {
		scenario = 'problems';
		const job = await run(203);
		expect(job).toMatchObject({ state: 'failed', error: 'pool_full', snapshot: null });
	});
	it('rollt nie ohne passenden Snapshot zurück', async () => {
		const job = await run(203, 'none');
		await expect(updates.rollback(await guest(203), job.id, null)).rejects.toThrow(/keinen Snapshot/);
		await expect(updates.rollback(await guest(203), 'gibt-es-nicht', null)).rejects.toThrow(/keinen Snapshot/);
	});
});

describe('Versionen', () => {
	it('unterscheidet verfügbar, aktuell und unbekannt', async () => {
		await vi.waitFor(async () => expect(updates.info(await guest(203))?.state).toBe('available'));
		expect(updates.info(await guest(103))).toEqual({ state: 'current', installed: '1.35.1' });
		expect(updates.info(await guest(104))?.state).toBe('unknown');
		expect(updates.info(await guest(304))).toMatchObject({ state: 'unknown', reason: expect.stringContaining('abgeschaltete') });
	});
	it('startet kein Update, wenn die App keinen Update-Befehl hat', async () => {
		await vi.waitFor(async () => expect(updates.info(await guest(101))).toMatchObject({ state: 'unknown', byHand: 'available', reason: expect.stringContaining('in ihrer Weboberfläche') }));
		await expect(updates.start(await guest(101), options('none'))).rejects.toThrow(/in ihrer Weboberfläche/);
	});
	it('sagt vor dem Update, wenn es Fragen stellen kann', async () => {
		await vi.waitFor(async () => expect(updates.info(await guest(102))).toMatchObject({ state: 'available', caution: expect.stringContaining('stellt dieses Update Fragen') }));
		expect(updates.info(await guest(203))).not.toHaveProperty('caution');
	});
	it('kennt Apps, die ein Paket sind, aus der Liste der wartenden Pakete', async () => {
		const waiting = [{ name: 'grafana', from: '12.3.0', to: '12.3.1', security: false, foreign: true, source: null, sourceFrom: null, sourceTo: null }];
		const ask = async (installed: string | null, system: Partial<HelperSystem>) => {
			const agent: HelperSource = {
				...helper,
				systems: async (node, wait) => (await helper.systems(node, wait)).map((entry) => (entry.vmid === 105 ? { ...entry, error: null, packages: 0, list: [], ...system } : entry))
			};
			const other = createUpdates({
				helper: agent, db, ownVmid: 100, jobsTtl: 0,
				releases: { project: () => null, stops: () => false, compare: () => Promise.resolve({ state: 'packages', names: ['grafana'], installed }) }
			});
			await other.sync(nodes);
			await vi.waitFor(async () => expect(other.info(await guest(105))?.state).not.toBe('checking'));
			return other.info(await guest(105));
		};
		expect(await ask('12.3.0', { packages: 1, list: waiting })).toEqual({ state: 'available', installed: '12.3.0', latest: '12.3.1' });
		expect(await ask('12.3.1', {})).toEqual({ state: 'current', installed: '12.3.1' });
		expect(await ask(null, {})).toMatchObject({ state: 'unknown' });
		expect(await ask('12.3.0', { packages: 1, list: null })).toMatchObject({ state: 'unknown' });
		expect(await ask('12.3.0', { error: 'sources' })).toMatchObject({ state: 'unknown' });
	});
});

describe('Proxmox-Hosts', () => {
	it('unterscheidet Updates, Neustart und unbekannt', async () => {
		await vi.waitFor(() => expect(updates.hostOs('pve-1').os).toMatchObject({ state: 'available', packages: 18, security: 5, kernel: true, incomplete: false }));
		expect(updates.hostOs('pve-2')).toMatchObject({ os: { state: 'current' }, restart: true });
		expect(updates.hostOs('pve-3').os).toMatchObject({ state: 'unknown', enterprise: true });
	});
	it('nennt nie aktuell, was unklar ist', async () => {
		const look = async (change: Partial<HelperHostSystem> | Error) => {
			const spy = vi.spyOn(helper, 'hostSystem');
			if (change instanceof Error) spy.mockRejectedValue(change);
			else spy.mockResolvedValue({ supported: true, name: 'Debian 13', packages: 0, security: 0, other: [], list: [], error: null, checkedAt: 5, incomplete: false, enterprise: false, restart: false, ...change });
			const fresh = createUpdates({ helper, releases: createDemoReleases({}), db, ownVmid: 100 });
			expect(fresh.hostOs('pve-1').os.state).toBe('checking');
			await fresh.sync(nodes);
			return fresh.hostOs('pve-1').os;
		};
		expect((await look({})).state).toBe('current');
		expect((await look({ checkedAt: null })).state).toBe('checking');
		expect((await look({ error: 'sources' })).state).toBe('unknown');
		expect((await look({ error: 'check' })).state).toBe('unknown');
		expect((await look(new HelperError('refused', '404', 'outdated'))).state).toBe('outdated');
		expect((await look(new HelperError('unreachable', 'weg'))).state).toBe('unknown');
		scenario = 'no-helper';
		expect(updates.hostOs('pve-1').os).toMatchObject({ state: 'unknown', reason: expect.stringContaining('fehlt') });
	});
});

describe('Backup-Dateien', () => {
	it('behält die letzte vollständige Liste', async () => {
		const spy = vi.spyOn(helper, 'backupFiles').mockResolvedValue({ complete: false, files: [] });
		const look = async () => {
			await updates.sync(['pve-1']);
			await vi.waitFor(() => expect(spy).toHaveBeenCalled());
			await Promise.resolve();
			return updates.backupFiles('pve-1');
		};
		updates = createUpdates({ helper, releases: createDemoReleases({}), db, ownVmid: 100 });
		expect(updates.backupFiles('pve-1')).toBeNull();
		expect(await look()).toBeNull();
		spy.mockRejectedValue(new HelperError('refused', '404', 'outdated'));
		updates = createUpdates({ helper, releases: createDemoReleases({}), db, ownVmid: 100 });
		expect(await look()).toBeNull();

		spy.mockResolvedValue({ complete: true, files: [{ vmid: 101, at: 5 }, { vmid: 101, at: 9 }] });
		updates = createUpdates({ helper, releases: createDemoReleases({}), db, ownVmid: 100 });
		await look();
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3_600_000 });
		try {
			spy.mockClear().mockResolvedValue({ complete: false, files: [] });
			expect((await look())?.starts).toEqual(new Map([[101, [5, 9]]]));
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('Ohne Agent', () => {
	it('sagt, was fehlt, und startet nichts', async () => {
		scenario = 'no-helper';
		expect(updates.problem('pve-1')?.title).toBe('Der Update Agent fehlt');
		expect(updates.info(await guest(203))).toMatchObject({ state: 'unknown' });
		await expect(updates.start(await guest(203), options('snapshot'))).rejects.toThrow(/Update Agent fehlt/);
	});
	it('behält bei einem Ausfall den letzten Stand und bremst die Seite nicht', async () => {
		await updates.sync(nodes);
		const before = updates.jobsOf(await guest(103));
		expect(before).toHaveLength(1);
		vi.spyOn(helper, 'jobs').mockRejectedValue(new HelperError('unreachable', 'weg'));
		await updates.sync(nodes);
		expect(updates.jobsOf(await guest(103))).toEqual(before);
		expect(updates.problem('pve-1')?.title).toContain('antwortet nicht');

		vi.spyOn(helper, 'jobs').mockReturnValue(new Promise(() => undefined));
		const slow = createUpdates({ helper, releases: createDemoReleases({}), db, ownVmid: 100 });
		const begin = Date.now();
		await slow.sync(nodes);
		expect(Date.now() - begin).toBeLessThan(1500);
	});
});

describe('Speicher für Backups', () => {
	const storage = (name: string, node: string | null, change: Partial<StorageInfo> = {}): StorageInfo => ({
		name, node, type: 'nfs', content: ['backup'], used: 1, size: 2, available: true, via: null, ...change
	});
	const all = [
		storage('nas', null, { size: 100, used: 90 }), storage('usb', 'a', { size: 100, used: 10 }), storage('usb', 'b'),
		storage('iso', 'a', { content: ['iso'], size: 999 }), storage('weg', null, { available: false, size: 999 })
	];
	const job = (name: string, change: Partial<BackupJob> = {}): BackupJob => ({ storage: name, node: null, all: true, vmids: [], exclude: [], ...change });
	const pick = (jobs: BackupJob[], node = 'a') => backupStorage({ vmid: 101, node }, all, jobs);
	it('nimmt den Speicher des Auftrags, der den Container schon sichert', () => {
		expect(pick([job('nas')])).toBe('nas');
		expect(pick([job('usb', { all: false, vmids: [102] }), job('nas', { all: false, vmids: [101] })])).toBe('nas');
	});
	it('nimmt sonst den mit dem meisten freien Platz', () => {
		expect(pick([])).toBe('usb');
		expect(pick([], 'c')).toBe('nas');
		expect(pick([job('nas', { exclude: [101] }), job('nas', { node: 'b' }), job('weg')])).toBe('usb');
		expect(backupStorage({ vmid: 101, node: 'a' }, [], [job('nas')])).toBeNull();
	});
});

it('vergleicht den Stand der Agents und rät nie', async () => {
	const stateWith = async (build: () => Promise<string | null>, helperBuild: string | null = 'neu') => {
		const some = createUpdates({ helper: { ...helper, build }, releases: createDemoReleases({}), db, ownVmid: 100, helperBuild });
		expect(some.helperState('pve-1').state).toBe('checking');
		await some.sync(['pve-1']);
		return some.helperState('pve-1');
	};
	expect((await stateWith(() => Promise.resolve('neu'))).state).toBe('current');
	expect((await stateWith(() => Promise.resolve('alt'))).state).toBe('outdated');
	expect((await stateWith(() => Promise.resolve(null))).state).toBe('outdated');
	expect((await stateWith(() => Promise.resolve(''))).state).toBe('unknown');
	expect((await stateWith(() => Promise.resolve('neu'), null)).state).toBe('unknown');
	expect(await stateWith(() => Promise.reject(new HelperError('unreachable', 'weg')))).toMatchObject({
		state: 'problem', problem: { title: 'Der Update Agent antwortet nicht' }
	});
	expect(await stateWith(() => Promise.reject(new HelperError('auth', '401')))).toMatchObject({ state: 'problem', rejected: true });
	scenario = 'no-helper';
	expect(updates.helperState('pve-1').state).toBe('missing');
});

it('erklärt, was beim automatischen Zurückrollen herauskam', async () => {
	const [job] = await helper.jobs('pve-1');
	const explain = (error: string, noRollback: string | null = null) => explainJob({ ...job!, state: 'failed', error, noRollback })!;
	expect(explain('rolled_back').title).toContain('alte Version läuft wieder');
	expect(explain('not_answering', 'down_before').hint).toContain('schon vor dem Update nicht geantwortet');
	expect(explain('not_answering', 'neuer-code').hint).toBe(explain('not_answering').hint);

	const guest103 = toService(await guest(103), undefined);
	vi.spyOn(helper, 'jobs').mockResolvedValue([{ ...job!, state: 'failed', error: 'rolled_back_down' }]);
	await updates.fetchJobs('pve-1');
	expect(updates.attention([guest103])).toMatchObject([{ tone: 'bad', title: expect.stringContaining('Läuft auch nach dem Zurückrollen nicht') }]);
});
