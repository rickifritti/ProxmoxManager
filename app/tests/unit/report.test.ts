import { describe, expect, it } from 'vitest';
import { t } from '#lib/i18n/index.ts';
import { buildReport, checkedLately, type ReportInput } from '#lib/report.ts';
import type { BackupInfo, ClosedHole, HostUpdate, OsInfo, SecurityInfo, Service } from '#lib/types.ts';

const hole = (id: string, score: number | null, exploited = false): ClosedHole => ({ id, score, exploited, url: `https://example.org/${id}` });
const ready = (packages: Record<string, ClosedHole[] | null>) =>
	({
		state: 'ready',
		changes: Object.entries(packages).map(([title, holes]) => ({ title, packages: [title], from: '1', to: '2', security: true, foreign: false, packedAgain: null, kernel: false, holes })),
		missing: 0,
		offline: false,
		exploitedKnown: true
	}) as SecurityInfo;
const service = (vmid: number, title: string) => ({ vmid, title, type: 'lxc', isOwn: false, os: { state: 'available', name: 'Debian 13', packages: 1, security: 1 } }) as unknown as Service;
const report = (security: ReportInput['security'], rest: Partial<ReportInput> = {}) =>
	buildReport({
		services: [service(101, 'Grafana'), service(102, 'Immich')],
		security,
		appSecurity: null,
		hostUpdates: [],
		own: { os: { state: 'current' } as unknown as OsInfo, security: null },
		backups: {},
		unreadableHosts: [],
		helpers: [],
		version: null,
		secondFactor: true,
		privileges: null,
		...rest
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

describe('Lücken, die Updates der Apps schließen', () => {
	const none = { 101: ready({ a: [] }), 102: ready({ a: [] }) };
	const service2 = (vmid: number, title: string) => ({ ...service(vmid, title), os: { state: 'current' }, update: { state: 'available', installed: '1', latest: '2' } }) as unknown as Service;
	const services = [service2(101, 'Grafana'), service2(102, 'Immich')];
	const area = (result: ReturnType<typeof report>, id: string) => result.areas.find((entry) => entry.id === id);
	const app = (packages: Record<string, ClosedHole[] | null>, unclear = 0) => ({ ...ready(packages), app: { unclear, silent: false } }) as SecurityInfo;

	it('nennt sie bei der App, im Anhang und als Feststellung', () => {
		const result = report(none, { services, appSecurity: { 101: app({ Grafana: [] }), 102: app({ Immich: [hole('CVE-2026-1', 7.2), hole('CVE-2026-2', 6.3)] }) } });
		expect(result.apps.map(({ name, holes }) => [name, holes?.count, holes?.best])).toEqual([['Immich', 2, 7.2], ['Grafana', 0, null]]);
		expect(result.holes?.map(({ id, packages, systems }) => ({ id, packages, systems }))).toEqual([
			{ id: 'CVE-2026-1', packages: ['Immich'], systems: ['Immich'] },
			{ id: 'CVE-2026-2', packages: ['Immich'], systems: ['Immich'] }
		]);
		expect(result.findings.map(({ id, systems }) => [id, systems])).toEqual([['apps', 'Immich']]);
		expect(area(result, 'apps')).toMatchObject({ tone: 'warn', findings: [1], value: t().report.areas.apps(2, 1) });
		expect(area(result, 'exploited')?.tone).toBe('good');
	});
	it('stuft eine schon ausgenutzte als dringend ein, ohne den Container doppelt zu zählen', () => {
		const bad = [hole('CVE-2026-1', 7.2, true)];
		const both = { ...service2(102, 'Immich'), os: { state: 'available', name: 'Debian 13', packages: 1, security: 1 } } as unknown as Service;
		const result = report({ 102: ready({ sudo: [hole('CVE-2025-1', 7.8, true)] }) }, { services: [both], appSecurity: { 102: app({ Immich: bad }) } });
		expect(result.findings).toMatchObject([{ id: 'exploited', systems: 'Immich', title: t().report.findings.exploited.title(1), refs: ['CVE-2025-1', 'CVE-2026-1'] }]);
		expect(area(result, 'apps')?.tone).toBe('bad');
		// Only the app is affected, so the security updates of the system are not
		const alone = report(none, { services, appSecurity: { 101: app({ Grafana: [] }), 102: app({ Immich: bad }) } });
		expect(area(alone, 'security')).toMatchObject({ tone: 'good', findings: [] });
	});
	it('hält „unbekannt“ und „unklar“ nicht für „keine“', () => {
		for (const info of [app({ Immich: null }), app({ Immich: [] }, 1), { state: 'failed' }] as SecurityInfo[]) {
			const result = report(none, { services, appSecurity: { 101: app({ Grafana: [] }), 102: info } });
			expect(result.holesState).not.toBe('known');
			expect(area(result, 'apps')).toMatchObject({ tone: 'unknown', value: t().report.areas.appsPartly });
			expect(result.unknown).toContain(t().report.unknown.apps('Immich'));
		}
		expect(area(report(null, { services }), 'apps')).toMatchObject({ tone: 'unknown', value: t().general.unknown });
		expect(report(none, { services, appSecurity: { 101: { state: 'checking' }, 102: app({ Immich: [] }) } })).toMatchObject({ checking: true, holesState: 'checking' });
		expect(area(report(none, { services, appSecurity: { 101: app({ Grafana: [] }), 102: app({ Immich: [] }) } }), 'apps')?.tone).toBe('good');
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
	it('sagt nicht „keine“, solange ein System seine Pakete nicht genannt hat', () => {
		const none = ready({ a: [] });
		const with2 = (os: object) => ({ services: [service(101, 'Grafana'), { ...service(102, 'Immich'), os } as unknown as Service] });
		const says = t().report.areas;
		const silent = report({ 101: none }, with2({ state: 'unknown', reason: 'stopped' }));
		expect(area(silent, 'exploited')).toMatchObject({ tone: 'unknown', value: says.exploitedPartly });
		expect(silent.unknown.some((line) => line.includes('Immich'))).toBe(true);
		const waits = report({ 101: none }, with2({ state: 'checking' }));
		expect(waits.checking).toBe(true);
		expect(area(waits, 'exploited')?.tone).toBe('unknown');
		// Nothing waits on the only system that has answered
		const current = { ...service(101, 'Grafana'), os: { state: 'current' } } as unknown as Service;
		for (const state of ['unknown', 'checking']) {
			const other = { ...service(102, 'Immich'), os: { state } } as unknown as Service;
			expect(area(report({}, { services: [current, other] }), 'security')).toMatchObject({ tone: 'unknown', value: says.securityPartly });
		}
		expect(area(report({}, { services: [current] }), 'security')).toMatchObject({ tone: 'good', value: says.securityNone });
	});
	it('nennt eine Version nur „aktuell“, wenn GitHub vor Kurzem gefragt wurde', () => {
		const version = (newer: string | null, checked: boolean) => report(null, { version: { now: '1.4.0', newer, checked } });
		expect(area(version(null, true), 'version')?.tone).toBe('good');
		expect(area(version(null, false), 'version')?.tone).toBe('unknown');
		expect(version(null, false).unknown).toContain(t().report.unknown.version);
		expect(version(null, true).unknown).not.toContain(t().report.unknown.version);
		expect(area(version('1.4.1', false), 'version')?.tone).toBe('warn');
		const day = 86_400;
		expect([null, 0, 7 * day, 9 * day].map((at) => checkedLately(at, 10 * day))).toEqual([false, false, false, true]);
	});
	it('stuft Update Agents, Token und Zwei-Faktor ein', () => {
		const agents = (...states: string[]) => ({ helpers: states.map((state, index) => ({ name: `pve-${index + 1}`, state })) as ReportInput['helpers'] });
		expect(area(report(null, agents('current', 'current')), 'agent')).toMatchObject({ tone: 'good', findings: [] });
		expect(area(report(null, agents()), 'agent')).toMatchObject({ tone: 'unknown', value: t().general.unknown });
		for (const [state, id] of [['outdated', 'agent'], ['problem', 'agent-problem'], ['missing', 'agent-missing']]) {
			const result = report(null, agents('current', state!));
			expect(result.findings.find((finding) => finding.id === id)?.systems).toBe('pve-2');
			expect(area(result, 'agent')?.tone).toBe('warn');
		}
		const open = report(null, { secondFactor: false });
		expect(open.findings.map(({ id }) => id)).toContain('factor');
		expect(area(open, 'factor')?.tone).toBe('warn');
		expect(area(report(null, { privileges: ['VM.Audit'] }), 'key')?.tone).toBe('good');
		expect(area(report(null, { privileges: ['VM.Audit', 'Sys.Modify'] }), 'key')?.tone).toBe('warn');
	});
	it('zählt nur Backups, die gewünscht sind, und nennt fehlende', () => {
		const backup = (tone: string, exempt = false) => ({ tone, exempt, runs: [], last: null, lastSuccess: null }) as unknown as BackupInfo;
		const good = report(null, { backups: { 101: backup('good'), 102: backup('bad', true) } });
		expect(good.backups).toMatchObject({ good: 1, wanted: 1, exempt: ['Immich'], troubled: [] });
		expect(area(good, 'backups')?.tone).toBe('good');
		expect(area(report(null, { backups: { 101: backup('good'), 102: backup('unknown') } }), 'backups')?.tone).toBe('unknown');
		const fresh = report(null, { backups: { 101: backup('good'), 102: { ...backup('unknown'), newUntil: 1 } } });
		expect(fresh.backups.new).toEqual(['Immich']);
		expect(fresh.unknown.join()).not.toContain('Immich');
		expect(area(report(null, { backups: { 101: backup('good') }, unreadableHosts: ['pve-2'] }), 'backups')?.tone).toBe('unknown');
	});
	it('nennt Hosts, die neu starten müssen oder keine Antwort geben', () => {
		const host = (name: string, state: string, restart = false) => ({ name, restart, os: { state }, security: null }) as unknown as HostUpdate;
		const restart = report(null, { hostUpdates: [host('pve-1', 'current', true), host('pve-2', 'current')] });
		expect(restart.findings.find(({ id }) => id === 'restart')?.systems).toBe('pve-1');
		expect(area(report(null, { hostUpdates: [host('pve-1', 'current')] }), 'restart')?.tone).toBe('good');
		expect(area(report(null, { hostUpdates: [host('pve-1', 'unknown')] }), 'restart')?.tone).toBe('unknown');
		expect(area(report(null), 'restart')?.tone).toBe('unknown');
	});
	it('zählt den Umfang', () => {
		expect(report(null).scope).toEqual({ hosts: 0, containers: 2, vms: 0 });
	});
});
