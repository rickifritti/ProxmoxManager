import { describe, expect, it } from 'vitest';
import { formatDay } from '../../src/lib/format.ts';
import { groupState, groupTasks, taskReason } from '../../src/lib/tasks.ts';
import type { Task } from '../../src/lib/types.ts';

const task = (upid: string, change: Partial<Task> = {}): Task => ({
	upid, node: 'pve-1', type: 'vzdump', vmid: null, user: 'root@pam', startedAt: 10_000, endedAt: 10_100, state: 'ok', result: 'OK', ...change
});
const ids = (groups: Task[][]) => groups.map((group) => group.map((entry) => entry.upid).join('+'));

describe('Aufgaben zusammenfassen', () => {
	it('fasst einen Backup-Auftrag auf mehreren Hosts zusammen, sortiert nach Host', () => {
		expect(ids(groupTasks([task('b', { node: 'pve-10', startedAt: 10_002 }), task('x', { type: 'vzstart', vmid: 101, startedAt: 10_001 }), task('a', { node: 'pve-2' })]))).toEqual(['a+b', 'x']);
	});
	it('trennt andere Nächte, denselben Host und Backups einzelner Dienste', () => {
		expect(ids(groupTasks([task('a', { startedAt: 90_000 }), task('b', { node: 'pve-2' }), task('c', { node: 'pve-2', startedAt: 9_990 }), task('d', { node: 'pve-3', vmid: 101 })]))).toEqual(['a', 'b', 'c', 'd']);
	});
	it('nimmt das schlechteste Ergebnis', () => {
		expect(groupState([task('a'), task('b', { state: 'warnings' })])).toBe('warnings');
		expect(groupState([task('a', { state: 'failed' }), task('b', { state: 'warnings' })])).toBe('failed');
		expect(groupState([task('a')])).toBe('ok');
	});
});

describe('Grund einer gescheiterten Aufgabe', () => {
	it('übersetzt bekannte Meldungen', () => {
		expect(taskReason('vzstart', "startup for container '103' failed")).toBe('Der Dienst ließ sich nicht starten.');
		expect(taskReason('qmshutdown', 'VM quit/powerdown failed - got timeout')).toContain('nicht rechtzeitig');
		expect(taskReason('vzstart', 'CT is locked (backup)')).toContain('gesperrt');
		expect(taskReason('vzdump', "storage 'nas' is not online")).toContain('Speicher für Backups');
	});
	it('lässt Unbekanntes stehen und spricht nur bei Backups vom Speicher dafür', () => {
		expect(taskReason('vzstart', 'something new')).toBe('something new');
		expect(taskReason('vzstart', "storage 'nas' is not online")).toBe("storage 'nas' is not online");
		expect(taskReason('vzstart', null)).toBe('Proxmox nennt keinen Grund.');
	});
});

describe('Tage', () => {
	it('nennt heute und gestern, sonst Wochentag und Datum', () => {
		const now = new Date(2026, 11, 25, 9);
		const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime() / 1000;
		expect(formatDay(at(25, 0), now)).toBe('Heute');
		expect(formatDay(at(24, 23), now)).toBe('Gestern');
		expect(formatDay(at(22, 12), now)).toBe('Dienstag, 22.12.');
	});
});
