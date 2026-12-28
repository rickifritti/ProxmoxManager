import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closedHoles, securityText, severity } from '../../src/lib/security.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import type { HelperPackage } from '../../src/lib/server/helper/source.ts';
import { baseScore } from '../../src/lib/server/services/cvss.ts';
import { programUpdate, programVersion } from '../../src/lib/server/services/programs.ts';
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
		// Version 4, from the calculator of FIRST
		['CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H', 10],
		['CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:N/SC:N/SI:N/SA:N', 9.3],
		['CVSS:4.0/AV:N/AC:H/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N/E:X', 9.2],
		['CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:H/SC:N/SI:N/SA:N', 8.7],
		['CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:P/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N', 5.3],
		['CVSS:4.0/AV:P/AC:H/AT:P/PR:H/UI:A/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N', 1],
		// Exactly between two numbers, rounded like the calculator does it
		['CVSS:4.0/AV:N/AC:L/AT:P/PR:H/UI:A/VC:L/VI:L/VA:L/SC:H/SI:H/SA:H', 4.9],
		['CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:N/SC:N/SI:N/SA:N', 0],
		['CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H', null],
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
	let aliases: Record<string, string[]>;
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
		const id = url.split('/').at(-1)!;
		if (aliases[id]) return answer({ aliases: aliases[id] });
		const vector = vectors[id];
		return answer(vector ? { severity: [...vector.split(' ').map((score) => ({ type: 'CVSS', score })), { type: 'Ubuntu', score: 'low' }] } : {});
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
		aliases = {};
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

	it('CVSS 4 zählt nur, wenn es keinen anderen Score gibt', async () => {
		const [old, recent] = ['CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H', 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:N/SC:N/SI:N/SA:N'];
		vectors = { 'DEBIAN-CVE-2025-0001': `${recent} ${old}`, 'DEBIAN-CVE-2025-0002': recent };
		const { info } = await look([pack()]);
		expect(Object.fromEntries(closedHoles(info).map(({ id, score }) => [id, score]))).toEqual({ 'CVE-2025-0001': 7.5, 'CVE-2025-0002': 9.3 });
	});

	it('ohne Score und ohne die Liste der ausgenutzten Lücken', async () => {
		broken = ['cisa.gov', '/vulns/DEBIAN-CVE-2025-0001'];
		const { info } = await look([pack()]);
		expect(info).toMatchObject({ offline: true, exploitedKnown: false });
		expect(info.changes[0]!.holes!.map(({ id, score }) => [id, score])).toEqual([['CVE-2025-0002', 7.8], ['CVE-2025-0001', null]]);
	});

	describe('Bekannte Programme aus anderen Quellen', () => {
		const sury = (name: string, before: string, after: string) =>
			pack({ name, from: before, to: after, security: false, foreign: true, source: 'php8.4', sourceFrom: before, sourceTo: after });
		const old = '8.4.27-1+debsuryorg13.1+1';
		beforeEach(() => {
			known['Bitnami php 8.4.1'] = ['BIT-php-2024-0001'];
			known['Bitnami php 8.4.27'] = ['BIT-php-2026-0001', 'BIT-php-min-2026-0002'];
			known['Bitnami php 8.4.29'] = ['BIT-php-min-2026-0002'];
			vectors['CVE-2026-0001'] = 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H';
		});

		it('vergleicht die Version des Programms und fasst seine Pakete zusammen', async () => {
			const { info } = await look([sury('php8.4', old, '8.4.29-2+debsuryorg13.1+1'), sury('php8.4-cli', old, '8.4.29-2+debsuryorg13.1+1')]);
			expect(info.changes).toHaveLength(1);
			expect(info.changes[0]).toMatchObject({ title: 'php8.4', packages: ['php8.4', 'php8.4-cli'], foreign: true, packedAgain: null });
			expect(info.changes[0]!.holes).toEqual([{ id: 'CVE-2026-0001', score: 9.8, exploited: false, url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-0001' }]);
			const sent = JSON.parse(load.mock.calls[0]![1]!.body as string) as { queries: unknown[] };
			expect(sent.queries).toEqual(['8.4.27', '8.4.29', '8.4.1'].map((version) => ({ version, package: { name: 'php', ecosystem: 'Bitnami' } })));
		});
		it('fragt nichts ab, wenn nur das Paket neu ist', async () => {
			const { info } = await look([sury('php8.4', '8.4.29-1+debsuryorg13.1+1', '8.4.29-2+debsuryorg13.1+1')]);
			expect(info.changes[0]).toMatchObject({ packedAgain: 'PHP', holes: [] });
			expect(load).not.toHaveBeenCalled();
		});
		it('ist unbekannt, wenn OSV das Programm nicht kennt oder nicht antwortet', async () => {
			const list = [sury('php8.4', old, '8.4.29-2+debsuryorg13.1+1')];
			delete known['Bitnami php 8.4.1'];
			expect((await look(list)).info.changes[0]!.holes).toBeNull();
			db = openDatabase(':memory:');
			broken = ['querybatch'];
			expect((await look(list)).info).toMatchObject({ offline: true, changes: [{ holes: null }] });
		});
		const other = (source: string, before: string, after: string) => pack({ name: source, from: before, to: after, foreign: true, source, sourceFrom: before, sourceTo: after });
		it('zählt eine Lücke mit mehreren Nummern bei Go nur einmal', async () => {
			const caddy = 'Go github.com/caddyserver/caddy/v2';
			known = { [`${caddy} 2.7.0`]: ['GO-2023-0001'], [`${caddy} 2.10.2`]: ['GHSA-aaaa-bbbb-cccc', 'GO-2026-0001', 'GO-2026-0002', 'GHSA-dddd-eeee-ffff', 'GO-2026-0003'], [`${caddy} 2.11.0`]: ['GO-2026-0003'] };
			aliases = {
				'GHSA-aaaa-bbbb-cccc': ['GO-2026-0001', 'CVE-2026-1111'], 'GO-2026-0001': ['CVE-2026-1111', 'GHSA-aaaa-bbbb-cccc'],
				'GO-2026-0002': ['GHSA-dddd-eeee-ffff'], 'GHSA-dddd-eeee-ffff': ['GO-2026-0002'], 'GO-2026-0003': ['CVE-2026-3333']
			};
			const { info } = await look([other('caddy', '2.10.2', '2.11.0')]);
			expect(info.changes[0]!.holes!.map(({ id, url }) => [id, url])).toEqual([
				['CVE-2026-1111', 'https://nvd.nist.gov/vuln/detail/CVE-2026-1111'],
				['GHSA-dddd-eeee-ffff', 'https://osv.dev/vulnerability/GHSA-dddd-eeee-ffff']
			]);
			db = openDatabase(':memory:');
			broken = ['/vulns/GO-2026-0003'];
			expect((await look([other('caddy', '2.10.2', '2.11.0')])).info).toMatchObject({ offline: true, changes: [{ holes: null }] });
		});
		it('sagt bei einem Paket mit mehreren Programmen nie „keine Lücke“', async () => {
			const one = 'Go github.com/containerd/containerd';
			known = { [`${one} 1.7.0`]: ['GO-2023-0001'], [`${one} 1.7.28`]: ['GO-2025-0001'], [`${one}/v2 2.2.0`]: [] };
			const upgrade = await look([other('containerd.io', '1.7.28-1~debian.13~trixie', '2.2.0-1~debian.13~trixie')]);
			expect(upgrade.info.changes[0]!.holes!.map(({ id }) => id)).toEqual(['GO-2025-0001']);
			expect((await look([other('containerd.io', '1.7.29-1', '1.7.30-1')])).info.changes[0]!.holes).toBeNull();
			expect((await look([other('containerd.io', '1.7.28-1', '1.7.28-2')])).info.changes[0]).toMatchObject({ packedAgain: 'containerd', holes: null });
		});
		it('geht auch, wenn das System selbst unbekannt ist', async () => {
			const { info } = await look([sury('php8.4', old, '8.4.29-2')], 'Debian');
			expect(info.changes[0]!.holes).toHaveLength(1);
		});
		it.each([
			['8.4.29-1+debsuryorg13.1+1', '8.4.29'],
			['1:11.4.8+maria~deb13', '11.4.8'],
			['17.6-1.pgdg130+1', '17.6'],
			['22.12.0-1nodesource1', '22.12.0'],
			['6:8.2.2-1rl1~trixie1', '8.2.2'],
			['21.0.5.0.0+11-0', '21.0.5'],
			['1.29.1-1~trixie', '1.29.1'],
			['18.5.1-ce.0', '18.5.1'],
			['2.528', '2.528'],
			['8.5.0~rc1-1+debsuryorg13.1+1', null],
			['12.0.1+security-01', null],
			['9.9p2-1', null]
		])('liest aus %s die Version %s', (version, program) => expect(programVersion(version)).toBe(program));
		it.each([
			['nodejs', 'Node.js'], ['temurin-21-jre', 'Java'], ['apache2', 'Apache'], ['tomcat10', 'Tomcat'], ['mariadb', 'MariaDB'], ['postgresql-17', 'PostgreSQL'], ['containerd.io', 'containerd'], ['gh', 'GitHub CLI'],
			['docker-ce', undefined], ['php-redis', undefined], ['mysql-community', undefined], ['nginx-module-x', undefined]
		])('%s ist %s', (source, label) => {
			expect(programUpdate(pack({ foreign: true, source, sourceFrom: '1.0-1', sourceTo: '1.1-1' }))?.label).toBe(label);
			expect(programUpdate(pack({ source, sourceFrom: '1.0-1', sourceTo: '1.1-1' }))).toBeNull();
		});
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
