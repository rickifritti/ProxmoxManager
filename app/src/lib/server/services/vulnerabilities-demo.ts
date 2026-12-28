import { GITHUB } from './advisories.ts';
import { EXPLOITED, OSV } from './vulnerabilities.ts';

const V = (rest: string) => `CVSS:3.1/${rest}`;
const V4 = (rest: string) => `CVSS:4.0/${rest}/SC:N/SI:N/SA:N`;
/** Real holes, but which demo version has them is partly made up. Without a vector, the score is unknown. */
const holes: Record<string, { fixed: string; cves: Record<string, string | null> }> = {
	openssl: {
		fixed: '3.5.4-1~deb13u2',
		cves: {
			'2025-9230': V('AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'),
			'2025-15467': V('AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H'),
			'2025-69420': V('AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H'),
			'2025-69421': V('AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H'),
			'2025-69419': V('AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N'),
			'2025-11187': V('AV:L/AC:L/PR:L/UI:R/S:U/C:L/I:L/A:H'),
			'2025-15468': V('AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:H')
		}
	},
	sudo: {
		fixed: '1.9.16p2-3+deb13u1',
		cves: { '2025-32463': V('AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H'), '2025-32462': V('AV:L/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H') }
	},
	curl: {
		fixed: '8.14.1-2+deb13u2',
		cves: { '2025-9086': V('AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H'), '2025-10148': V('AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N') }
	},
	'libpng1.6': {
		fixed: '1.6.48-1+deb13u1',
		cves: { '2025-65018': V('AV:L/AC:L/PR:N/UI:R/S:U/C:N/I:H/A:H'), '2025-64720': V('AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:N/A:H') }
	},
	gnutls28: { fixed: '3.8.9-3+deb13u1', cves: { '2025-9820': V('AV:L/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:L') } },
	// The security release of PHP from 17 December 2026
	php: {
		fixed: '8.4.29',
		cves: {
			'2026-151070': V4('AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:N'),
			'2026-128988': V4('AV:N/AC:H/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H'),
			'2026-150630': V4('AV:N/AC:H/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H'),
			'2026-151113': V4('AV:N/AC:H/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H'),
			'2026-150691': V4('AV:N/AC:H/AT:P/PR:N/UI:N/VC:H/VI:H/VA:H'),
			'2024-8928': V4('AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:H'),
			'2026-150185': V4('AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:H'),
			'2026-150739': V4('AV:N/AC:H/AT:N/PR:N/UI:N/VC:N/VI:N/VA:H'),
			'2026-151055': V4('AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:L'),
			'2026-151056': V4('AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:L'),
			'2026-151083': V4('AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:N/VA:N'),
			'2026-151112': V4('AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:N/VA:N'),
			'2026-150690': V4('AV:N/AC:L/AT:P/PR:N/UI:N/VC:N/VI:N/VA:L'),
			'2026-150728': V4('AV:N/AC:L/AT:P/PR:N/UI:N/VC:L/VI:N/VA:N'),
			'2026-150387': V4('AV:N/AC:L/AT:N/PR:N/UI:P/VC:L/VI:L/VA:N')
		}
	},
	node: { fixed: '22.13.1', cves: { '2025-23084': 'CVSS:3.0/AV:L/AC:L/PR:L/UI:R/S:U/C:H/I:L/A:N', '2025-23083': null, '2025-23085': null } },
	sqlite3: { fixed: '3.46.1-7+deb13u1', cves: { '2025-7709': null } }
};
const exploited = ['CVE-2025-32463'];

/** Real advisories of these projects: number, score, affected and fixed versions */
const advisories: Record<string, [id: string, score: number | null, range: string, patched: string][]> = {
	'immich-app/immich': [
		['CVE-2026-23896', 7.2, '< 2.4.1', '>= 2.5.0'],
		['CVE-2026-25118', 6.3, '< v2.5.2', '>= 2.6.0'],
		['CVE-2026-40096', 5.1, '< 2.7.3', '>= 2.7.3'],
		['CVE-2025-43856', 9, '< v1.132.0', '>= v1.132.0']
	],
	'paperless-ngx/paperless-ngx': [
		['GHSA-24x5-wp64-9fcc', 3.5, '<2.20.2', '2.20.2'],
		['GHSA-6653-vcx4-69mc', 2.4, '2.1.4.0 - 2.20.1', '2.20.2'],
		['GHSA-7cq3-mhxq-w946', null, '>= 1.7.0-rc1', '2.20.3'],
		['GHSA-28cf-xvcf-hw6m', 4.3, '< v2.20.3', 'v2.20.4']
	],
	'mealie-recipes/mealie': [
		['GHSA-ffx9-4vvj-2rrq', 8.7, '< 3.20.0', '3.20.0'],
		['GHSA-ffm3-6h69-69jh', 8.1, '< 3.21.0', '3.21.0']
	]
};

interface Query {
	version: string;
	package: { name: string; ecosystem: string };
}

/** Stands in for OSV.dev, GitHub and the list of CISA. */
export const demoWeb: typeof fetch = (input, init) => {
	const url = input instanceof Request ? input.url : String(input);
	if (url === EXPLOITED) return Promise.resolve(Response.json({ vulnerabilities: exploited.map((cveID) => ({ cveID })) }));
	if (url.startsWith(GITHUB)) {
		const repo = url.slice(GITHUB.length + 1).split('/security-advisories')[0]!;
		const list = (advisories[repo] ?? []).map(([id, score, range, patched]) => ({
			[id.startsWith('CVE') ? 'cve_id' : 'ghsa_id']: id,
			html_url: id.startsWith('CVE') ? `https://github.com/${repo}/security/advisories` : `https://github.com/${repo}/security/advisories/${id}`,
			cvss_severities: { cvss_v3: { score } },
			vulnerabilities: [{ package: { name: repo.split('/')[1] }, vulnerable_version_range: range, patched_versions: patched }]
		}));
		return Promise.resolve(Response.json(list));
	}
	if (url === `${OSV}/querybatch`) {
		const { queries } = JSON.parse(init?.body as string) as { queries: Query[] };
		const results = queries.map(({ version, package: { name, ecosystem } }) => {
			const known = holes[name];
			return known && known.fixed !== version ? { vulns: Object.keys(known.cves).map((cve) => ({ id: ecosystem === 'Bitnami' ? `BIT-${name}-${cve}` : `DEBIAN-CVE-${cve}` })) } : {};
		});
		return Promise.resolve(Response.json({ results }));
	}
	const cve = /\/(?:DEBIAN-)?CVE-([\d-]+)$/.exec(url)?.[1] ?? '';
	const vector = Object.values(holes).find(({ cves }) => cve in cves)?.cves[cve];
	return Promise.resolve(Response.json({ severity: vector ? [{ type: vector.startsWith('CVSS:4') ? 'CVSS_V4' : 'CVSS_V3', score: vector }] : [] }));
};
