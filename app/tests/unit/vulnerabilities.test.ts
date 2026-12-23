import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closedHoles, securityText, severity } from '../../src/lib/security.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import type { HelperPackage } from '../../src/lib/server/helper/source.ts';
import { baseScore } from '../../src/lib/server/services/cvss.ts';
import { createVulnerabilities, EXPLOITED, OSV } from '../../src/lib/server/services/vulnerabilities.ts';
import type { SecurityInfo } from '../../src/lib/types.ts';

describe('Score aus dem CVSS-Vektor', () => {
	// The expected values are those that NVD shows for these vectors.
	it.each([
		['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 9.8],
		['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H', 10],
		['CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H', 8.8],
		['CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H', 8.8],
		['CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', 7.8],
		['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', 7.5],
		['CVSS:3.0/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', 6.1],
		['CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:H', 5.9],
		['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N', 0],
		['CVSS:3.1/AV:N/AC:L', null],
		['CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N', null],
		['low', null]
	])('%s', (vector, score) => expect(baseScore(vector)).toBe(score));

	it('Stufen', () => {
		expect([9, 8.9, 6.9, 3.9, null].map((score) => severity(score).label)).toEqual(['Kritisch', 'Hoch', 'Mittel', 'Niedrig', 'Score unbekannt']);
	});
});

describe('Geschlossene Lücken', () => {
	let db: DatabaseSync;
	let known: Record<string, string[]>;
	let vectors: Record<string, string>;
	let broken: string[];
	let pageSize: number;
	const answer = (value: unknown) => Promise.resolve(Response.json(value));
	const load = vi.fn((input: string | URL | Request, init?: RequestInit) => {
		const url = String(input);
		if (broken.some((part) => url.includes(part))) return Promise.reject(new Error('weg'));
		if (url === EXPLOITED) return answer({ vulnerabilities: [{ cveID: 'CVE-2025-0002' }] });
		if (url === `${OSV}/querybatch`) {
			const { queries } = JSON.parse(init?.body as string) as { queries: { version: string; package: { name: string; ecosystem: string }; page_token?: string }[] };
			return answer({
				results: queries.map((query) => {
					const ids = known[`${query.package.ecosystem} ${query.package.name} ${query.version}`] ?? [];
					const start = Number(query.page_token ?? 0);
					const end = start + pageSize;
					return { vulns: ids.slice(start, end).map((id) => ({ id })), ...(end < ids.length ? { next_page_token: String(end) } : {}) };
				})
			});
		}
		const vector = vectors[url.split('/').at(-1)!];
		return answer(vector ? { severity: [{ type: 'CVSS_V3', score: vector }, { type: 'Ubuntu', score: 'low' }] } : {});
	});
	const pack = (change: Partial<HelperPackage> = {}): HelperPackage => ({
		name: 'libssl3t64', from: '3.5.1', to: '3.5.4', security: true, foreign: false, source: 'openssl', sourceFrom: '3.5.1', sourceTo: '3.5.4', ...change
	});
	const look = async (list: HelperPackage[] | null, name = 'Debian 13') => {
		const service = createVulnerabilities(db, load as typeof fetch);
		const system = { name, packages: list?.length ?? 1, list };
		const first = service.view(system);
		await service.settled();
		return { first, info: service.view(system) as Extract<SecurityInfo, { state: 'ready' }> };
	};
	beforeEach(() => {
		db = openDatabase(':memory:');
		load.mockClear();
		broken = [];
		pageSize = 100;
		known = {
			'Debian:13 openssl 3.5.1': ['DEBIAN-CVE-2025-0001', 'DEBIAN-CVE-2025-0002', 'DEBIAN-CVE-2025-0003', 'DSA-1-1'],
			'Debian:13 openssl 3.5.4': ['DEBIAN-CVE-2025-0003']
		};
		vectors = {
			'DEBIAN-CVE-2025-0001': 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
			'DEBIAN-CVE-2025-0002': 'CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H'
		};
	});

	it('zählt nur, was die neue Version nicht mehr hat, ausgenutzte zuerst', async () => {
		const { first, info } = await look([pack(), pack({ name: 'openssl' })]);
		expect(first).toEqual({ state: 'checking' });
		expect(info.changes).toHaveLength(1);
		expect(info.changes[0]).toMatchObject({ title: 'openssl', packages: ['libssl3t64', 'openssl'], from: '3.5.1', to: '3.5.4' });
		expect(info.changes[0]!.holes).toEqual([
			{ id: 'CVE-2025-0002', score: 7.8, exploited: true, url: 'https://security-tracker.debian.org/tracker/CVE-2025-0002' },
			{ id: 'CVE-2025-0001', score: 9.8, exploited: false, url: 'https://security-tracker.debian.org/tracker/CVE-2025-0001' }
		]);
		expect(securityText(info)).toBe('Schließt 2 Lücken, höchster Score 9,8');
	});

	it('schickt nur Namen und Versionen von Debian-Paketen und merkt sich die Antworten', async () => {
		await look([pack(), pack({ name: 'grafana', foreign: true, source: null, sourceFrom: null, sourceTo: null })]);
		const bodies = load.mock.calls.flatMap(([, init]) => (init?.body ? [init.body as string] : []));
		expect(bodies).toEqual([
			JSON.stringify({ queries: ['3.5.1', '3.5.4'].map((version) => ({ version, package: { name: 'openssl', ecosystem: 'Debian:13' } })) })
		]);
		load.mockClear();
		await look([pack()]);
		expect(load).not.toHaveBeenCalled();
	});

	it('liest alle Seiten, bevor verglichen wird', async () => {
		pageSize = 1;
		const { info } = await look([pack()]);
		expect(closedHoles(info).map((hole) => hole.id)).toEqual(['CVE-2025-0002', 'CVE-2025-0001']);
	});

	it('Unklares ist unbekannt und nie „keine Lücke“', async () => {
		broken = ['querybatch'];
		const { info } = await look([pack()]);
		expect(info).toMatchObject({ offline: true, changes: [{ holes: null }] });
		expect(securityText(info)).toBe('Unbekannt, welche Lücken das schließt');

		broken = [];
		const foreign = await look([pack({ foreign: true }), pack({ name: 'bash', source: 'bash' })]);
		expect(securityText(foreign.info)).toBe('Schließt keine bekannten Lücken. Bei 1 Paket unbekannt');
		expect((await look([pack({ source: null })])).info.changes[0]!.holes).toBeNull();
		expect((await look([pack()], 'Debian')).info.changes[0]!.holes).toBeNull();
		expect((await look(null)).first).toEqual({ state: 'outdated' });
	});

	it('ohne Score und ohne die Liste der ausgenutzten Lücken', async () => {
		broken = ['cisa.gov', '/vulns/DEBIAN-CVE-2025-0001'];
		const { info } = await look([pack()]);
		expect(info).toMatchObject({ offline: true, exploitedKnown: false });
		expect(info.changes[0]!.holes!.map(({ id, score }) => [id, score])).toEqual([['CVE-2025-0002', 7.8], ['CVE-2025-0001', null]]);
	});

	it('Lücken im Kernel zählen im Container nicht', async () => {
		const { info } = await look([pack({ name: 'linux-libc-dev', source: 'linux' }), pack({ name: 'x', source: 'linux-atm' })]);
		expect(info.changes.map(({ title, kernel, holes }) => [title, kernel, holes])).toEqual([['linux-libc-dev', true, []], ['x', false, []]]);
		expect(load.mock.calls.map(([, init]) => init?.body as string).join()).not.toContain('"linux"');
	});

	it('Ubuntu verlinkt auf Ubuntu, neue Pakete schließen nichts', async () => {
		known = { 'Ubuntu:24.04 openssl 3.5.1': ['UBUNTU-CVE-2024-6119'] };
		const { info } = await look([pack(), pack({ name: 'libneu', from: null, source: 'neu', sourceFrom: null })], 'Ubuntu 24.04');
		expect(closedHoles(info)[0]!.url).toBe('https://ubuntu.com/security/CVE-2024-6119');
		expect(info.changes.find((change) => change.title === 'libneu')!.holes).toEqual([]);
	});
});
