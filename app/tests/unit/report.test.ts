import { describe, expect, it } from 'vitest';
import { t } from '#lib/i18n/index.ts';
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

describe('Was der Bericht über Lücken nicht weiß', () => {
	const answer = (packages: Record<string, ClosedHole[] | null>, rest: object) => ({ ...ready(packages), ...rest }) as SecurityInfo;
	const de = t().report.unknown;

	it('hält „nicht abrufbar“ nicht für „keine Lücken“', () => {
		for (const info of [answer({ a: null }, { offline: true }), { state: 'failed' }, { state: 'outdated' }] as SecurityInfo[]) {
			const result = report({ 101: info, 102: ready({ a: [] }) });
			expect(result.holesState).toBe('unavailable');
			expect(result.unknown).toContain(de.offline);
		}
	});
	it('kennt „wird geprüft“, „teils unbekannt“ und „bekannt“', () => {
		expect(report({ 101: { state: 'checking' }, 102: ready({ a: [] }) })).toMatchObject({ holesState: 'checking', checking: true });
		expect(report({ 101: ready({ a: null }), 102: ready({ a: [] }) }).holesState).toBe('partly');
		expect(report({ 101: ready({ a: [] }), 102: ready({ a: [] }) }).holesState).toBe('known');
		expect(report(null).holesState).toBe('off');
	});
	it('sagt es, wenn die Liste der ausgenutzten Lücken fehlt', () => {
		const some = { a: [hole('CVE-2025-1', 7)] };
		const missing = report({ 101: answer(some, { exploitedKnown: false }) });
		expect(missing.exploitedKnown).toBe(false);
		expect(missing.unknown).toContain(de.exploited);
		const known = report({ 101: ready(some) });
		expect(known.exploitedKnown).toBe(true);
		expect(known.unknown).not.toContain(de.exploited);
	});
});

describe('Feststellungen und Übersicht nach Bereich', () => {
	const some = { 101: ready({ sudo: [hole('CVE-2025-1', 7.8, true)] }), 102: ready({ openssl: [hole('CVE-2025-2', 9.8)] }) };
	const area = (result: ReturnType<typeof report>, id: string) => result.areas.find((entry) => entry.id === id);

	it('nennt zu jeder Feststellung, wer betroffen ist, und zeigt aus der Übersicht darauf', () => {
		const result = report(some);
		expect(result.findings.map(({ id, tone, systems, refs }) => ({ id, tone, systems, refs }))).toEqual([
			{ id: 'exploited', tone: 'bad', systems: 'Grafana', refs: ['CVE-2025-1'] },
			{ id: 'security', tone: 'warn', systems: 'Immich', refs: undefined }
		]);
		expect(result.findings.every(({ action }) => action !== '')).toBe(true);
		expect(area(result, 'exploited')).toMatchObject({ tone: 'bad', findings: [1] });
		expect(area(result, 'security')).toMatchObject({ tone: 'bad', findings: [1, 2] });
	});
	it('nennt nur „in Ordnung“, was die App wirklich weiß', () => {
		const none = ready({ a: [] });
		expect(area(report({ 101: none, 102: none }), 'exploited')?.tone).toBe('good');
		for (const info of [ready({ a: null }), { state: 'failed' }, { state: 'checking' }] as SecurityInfo[]) {
			expect(area(report({ 101: info, 102: none }), 'exploited')?.tone).toBe('unknown');
		}
		expect(area(report(null), 'exploited')?.tone).toBe('unknown');
		// No key, no version and no agent known in this test
		for (const id of ['key', 'version', 'agent']) expect(area(report(null), id)?.tone).toBe('unknown');
		expect(area(report(null), 'factor')?.tone).toBe('good');
	});
	it('zählt den Umfang', () => {
		expect(report(null).scope).toEqual({ hosts: 0, containers: 2, vms: 0 });
	});
});
