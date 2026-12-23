import { EXPLOITED, OSV } from './vulnerabilities.ts';

const V = (rest: string) => `CVSS:3.1/${rest}`;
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
	sqlite3: { fixed: '3.46.1-7+deb13u1', cves: { '2025-7709': null } }
};
const exploited = ['CVE-2025-32463'];

interface Query {
	version: string;
	package: { name: string };
}

/** Stands in for OSV.dev and the list of CISA. */
export const demoWeb: typeof fetch = (input, init) => {
	const url = input instanceof Request ? input.url : String(input);
	if (url === EXPLOITED) return Promise.resolve(Response.json({ vulnerabilities: exploited.map((cveID) => ({ cveID })) }));
	if (url === `${OSV}/querybatch`) {
		const { queries } = JSON.parse(init?.body as string) as { queries: Query[] };
		const results = queries.map(({ version, package: { name } }) => {
			const known = holes[name];
			return known && known.fixed !== version ? { vulns: Object.keys(known.cves).map((cve) => ({ id: `DEBIAN-CVE-${cve}` })) } : {};
		});
		return Promise.resolve(Response.json({ results }));
	}
	const cve = url.split('/DEBIAN-CVE-')[1] ?? '';
	const vector = Object.values(holes).find(({ cves }) => cve in cves)?.cves[cve];
	return Promise.resolve(Response.json({ severity: vector ? [{ type: 'CVSS_V3', score: vector }] : [] }));
};
