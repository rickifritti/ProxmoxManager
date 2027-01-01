import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { availableActions } from '../../src/lib/power.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { createDemoSource } from '../../src/lib/server/proxmox/demo.ts';
import { ProxmoxError, type ProxmoxSource } from '../../src/lib/server/proxmox/source.ts';
import { createPower, explainFailure, Refused, type Power } from '../../src/lib/server/services/power.ts';
import type { Guest } from '../../src/lib/types.ts';

let db: DatabaseSync;
let source: ProxmoxSource;
let power: Power;

beforeEach(() => {
	db = openDatabase(':memory:');
	source = createDemoSource(() => 'healthy', 100);
	power = createPower({ source, db, ownVmid: 100, onChange: () => undefined, pollMs: 5 });
});

const guest = async (vmid: number): Promise<Guest> =>
	(await source.overview()).guests.find((entry) => entry.vmid === vmid)!;
const finished = () => vi.waitFor(() => expect(power.list().some((op) => op.state === 'running')).toBe(false), 3000);
const isOff = async (vmid: number) => power.turnedOff((await source.overview()).guests).has(vmid);

describe('Erlaubte Aktionen', () => {
	const base = { status: 'running', isOwn: false, nodeOnline: true, busy: null } as const;
	it('passen zum Zustand', () => {
		expect(availableActions(base)).toEqual(['reboot', 'shutdown', 'stop']);
		expect(availableActions({ ...base, status: 'stopped' })).toEqual(['start']);
		expect(availableActions({ ...base, status: 'unknown' })).toEqual([]);
		expect(availableActions({ ...base, nodeOnline: false })).toEqual([]);
		expect(availableActions({ ...base, isOwn: true })).toEqual([]);
		expect(availableActions({ ...base, busy: 'reboot' })).toEqual([]);
		expect(availableActions({ ...base, busy: 'shutdown' })).toEqual(['stop']);
	});
});

describe('Steuern', () => {
	it('sperrt den eigenen Container für jede Aktion', async () => {
		const spy = vi.spyOn(source, 'power');
		const own = await guest(100);
		for (const action of ['start', 'shutdown', 'reboot', 'stop'] as const) {
			expect(() => power.run(own, action, true)).toThrow(Refused);
		}
		expect(spy).not.toHaveBeenCalled();
	});
	it('fährt herunter, merkt sich die Absicht und vergisst sie beim Starten', async () => {
		power.run(await guest(104), 'shutdown', true);
		await finished();
		expect(power.list()[0]).toMatchObject({ state: 'done' });
		expect((await guest(104)).status).toBe('stopped');
		expect(await isOff(104)).toBe(true);
		power.run(await guest(104), 'start', true);
		await finished();
		expect((await guest(104)).status).toBe('running');
		expect(await isOff(104)).toBe(false);
	});
	it('schaltet nichts, während ein Update beauftragt wird, und umgekehrt', async () => {
		const jellyfin = await guest(104);
		let sent = () => {};
		const order = power.reserve(104, () => new Promise<void>((resolve) => (sent = resolve)));
		expect(() => power.run(jellyfin, 'shutdown', true)).toThrow(/wird gerade aktualisiert/);
		await expect(power.reserve(104, () => Promise.resolve())).rejects.toThrow(/läuft bereits ein Update/);
		sent();
		await order;
		await expect(power.reserve(104, () => Promise.reject(new Error('weg')))).rejects.toThrow('weg');

		power.run(jellyfin, 'reboot', true);
		const work = vi.fn(() => Promise.resolve());
		await expect(power.reserve(104, work)).rejects.toThrow(/andere Aktion/);
		expect(work).not.toHaveBeenCalled();
		await finished();
		await power.reserve(104, work);
		expect(work).toHaveBeenCalledOnce();
	});
	it('lässt je Dienst nur eine Aktion zu', async () => {
		const jellyfin = await guest(104);
		power.run(jellyfin, 'reboot', true);
		expect(() => power.run(jellyfin, 'reboot', true)).toThrow(/läuft bereits/);
		await finished();
	});
	it('startet Container in zwei Schritten neu, VMs in einem', async () => {
		const spy = vi.spyOn(source, 'power');
		power.run(await guest(104), 'reboot', true);
		await finished();
		expect(spy.mock.calls.map(([, action]) => action)).toEqual(['shutdown', 'start']);
		expect(await isOff(104)).toBe(false);
		spy.mockClear();
		power.run({ ...(await guest(104)), type: 'qemu' }, 'reboot', true);
		await finished();
		expect(spy.mock.calls.map(([, action]) => action)).toEqual(['reboot']);
	});
	it('stoppt bei einem hängenden Dienst nie von selbst hart', async () => {
		const spy = vi.spyOn(source, 'power');
		for (const action of ['shutdown', 'reboot'] as const) {
			power.run({ ...(await guest(301)), type: 'lxc' }, action, true);
			await finished();
			expect(power.list().at(-1)).toMatchObject({ state: 'failed', offer: 'stop' });
		}
		expect(spy.mock.calls.map(([, action]) => action)).toEqual(['shutdown', 'shutdown']);
		expect((await guest(301)).status).toBe('running');
		expect(await isOff(301)).toBe(false);
	});
	it('ersetzt ein hängendes Herunterfahren durch hartes Stoppen', async () => {
		const nas = await guest(301);
		power.run(nas, 'shutdown', true);
		await vi.waitFor(async () => expect((await source.tasks()).some((t) => t.type === 'qmshutdown')).toBe(true));
		power.run(nas, 'stop', true);
		await finished();
		expect(power.list().map((op) => [op.action, op.state])).toEqual([['stop', 'done']]);
		expect(await isOff(301)).toBe(true);
	});
	it('übersteht kurze Aussetzer beim Beobachten', async () => {
		const task = source.task.bind(source);
		let failures = 3;
		vi.spyOn(source, 'task').mockImplementation((node, upid) =>
			failures-- > 0 ? Promise.reject(new ProxmoxError('unreachable', 'weg')) : task(node, upid)
		);
		power.run(await guest(104), 'shutdown', true);
		await finished();
		expect(power.list()[0]?.state).toBe('done');
	});
	it('behält Fehler, bis sie geschlossen werden', async () => {
		power.run(await guest(305), 'start', true);
		await finished();
		const [failed] = power.list();
		expect(failed).toMatchObject({ state: 'failed', offer: 'start', problem: { title: 'Der Dienst konnte nicht starten' } });
		power.dismiss(failed!.id);
		expect(power.list()).toEqual([]);
	});
});

describe('Fehler in Klartext', () => {
	it.each([
		['shutdown', 'container did not stop', 'reagiert nicht', 'stop'],
		['shutdown', 'VM quit/powerdown failed - got timeout', 'reagiert nicht', 'stop'],
		['stop', 'container did not stop', 'Stoppen ist fehlgeschlagen', null],
		['start', 'CT is locked (backup)', 'gesperrt', null],
		['shutdown', '500 CT 101 not running', 'schon geändert', null],
		['start', 'cluster not ready - no quorum?', 'keine Mehrheit', null]
	] as const)('%s: %s', (action, message, title, offer) => {
		const result = explainFailure(action, new ProxmoxError('other', message));
		expect(result.problem.title).toContain(title);
		expect(result.problem.detail).toBe(message);
		expect(result.offer).toBe(offer);
	});
	it('nennt fehlende Rechte und unklare Zustellung', () => {
		expect(explainFailure('start', new ProxmoxError('forbidden', '403')).problem.hint).toContain('VM.PowerMgmt');
		expect(explainFailure('start', new ProxmoxError('timeout', 'x', true)).problem.hint).toContain('trotzdem');
	});
});
