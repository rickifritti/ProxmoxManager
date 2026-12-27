import { describe, expect, it } from 'vitest';
import { buildReport, type ReportInput } from '#lib/report.ts';
import type { ClosedHole, SecurityInfo, Service } from '#lib/types.ts';

const hole = (id: string, score: number | null, exploited = false): ClosedHole => ({ id, score, exploited, url: `https://example.org/${id}` });
const ready = (packages: Record<string, ClosedHole[] | null>) =>
	({
		state: 'ready',
		changes: Object.entries(packages).map(([title, holes]) => ({ title, packages: [title], from: '1', to: '2', security: true, foreign: false, kernel: false, holes })),
		missing: 0,
		offline: false,
		exploitedKnown: true
	}) as SecurityInfo;
const service = (vmid: number, title: string) => ({ vmid, title, type: 'lxc', isOwn: false, os: { state: 'available', name: 'Debian 13', packages: 1, security: 1 } }) as unknown as Service;
const report = (security: ReportInput['security']) =>
	buildReport({
		services: [service(101, 'Grafana'), service(102, 'Immich')],
		security,
		hostUpdates: [],
		own: { os: null, security: null },
		backups: {},
		unreadableHosts: [],
		helpers: [],
		version: null,
		secondFactor: true,
		privileges: null
	});

describe('Liste der Lücken im Sicherheitsbericht', () => {
	it('nennt jede Lücke einmal, mit allen Paketen und Systemen', () => {
		const same = hole('CVE-2025-1', 7.5);
		expect(report({ 101: ready({ openssl: [same], curl: [same] }), 102: ready({ openssl: [same] }) }).holes).toEqual([{ ...same, packages: ['openssl', 'curl'], systems: ['Grafana', 'Immich'] }]);
	});
	it('zeigt ausgenutzte zuerst, dann nach Score, unbekannte zuletzt', () => {
		const list = report({ 101: ready({ a: [hole('CVE-2025-1', null), hole('CVE-2025-2', 9.8), hole('CVE-2025-3', 5)], b: [hole('CVE-2025-4', 7.8, true)] }) }).holes;
		expect(list?.map(({ id }) => id)).toEqual(['CVE-2025-4', 'CVE-2025-2', 'CVE-2025-3', 'CVE-2025-1']);
	});
	it('nimmt den höheren Score, wenn die Angaben abweichen', () => {
		for (const [first, second] of [[5, 8.1], [8.1, 5], [null, 8.1], [8.1, null]] as [number | null, number | null][]) {
			expect(report({ 101: ready({ a: [hole('CVE-2025-1', first)] }), 102: ready({ a: [hole('CVE-2025-1', second)] }) }).holes?.[0]?.score).toBe(8.1);
		}
	});
	it('unterscheidet „nicht abgefragt“ von „keine“', () => {
		expect(report(null).holes).toBeNull();
		expect(report({ 101: ready({ a: null }) }).holes).toEqual([]);
	});
});
