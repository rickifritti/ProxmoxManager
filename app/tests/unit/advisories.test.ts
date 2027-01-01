import { beforeEach, describe, expect, it, vi } from 'vitest';
import { securityText } from '../../src/lib/security.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { createAdvisories, GITHUB, judge } from '../../src/lib/server/services/advisories.ts';
import type { SecurityInfo } from '../../src/lib/types.ts';

describe('Betroffene Versionen einer Meldung', () => {
	// The forms are those that real projects use.
	it.each([
		['<2.20.2', '2.20.2', '2.20.1', '2.20.3', 'closed'],
		['<= v3.3.6', 'v3.4.0', '3.3.0', '3.4.0', 'closed'],
		['≤ 1.36.0', '1.37.0', '1.36.0', '1.37.0', 'closed'],
		['2.1.4.0 - 2.20.1', '2.20.2', '2.20.1', '2.20.2', 'closed'],
		['3.0–3.3.2', '3.3.3', '3.1.0', '3.3.3', 'closed'],
		['>= 2.0.0 && <= 2.1.3', '2.2.0', '2.0.2', '2.2.0', 'closed'],
		['>=2.5.80 <2.5.151', '2.5.151', '2.5.90', '2.5.151', 'closed'],
		['>= 1.23.0', '2.2.1', '2.0.2', '2.2.1', 'closed'],
		['<2.6.0', '', '2.5.0', '2.6.0', 'closed'],
		['v3.2.2', 'v3.2.4', '3.2.2', '3.2.4', 'closed'],
		['<= 2.0.0-beta.4', '2.0.0', '2.0.0-beta.3', '2.0.0', 'closed'],
		// Already fixed, not affected yet, or still open afterwards
		['<2.20.2', '2.20.2', '2.20.2', '2.20.3', 'other'],
		['>= 3.0.0, <= 3.0.3', '3.0.4', '2.9.0', '3.1.0', 'other'],
		['< 2.7.3', '>= 2.7.3', '2.3.1', '2.6.3', 'other'],
		['*', '', '2.0.0', '2.1.0', 'other'],
		// It cannot be said for sure
		['<= 3.0.3', '', '3.0.0', '3.1.0', 'unclear'],
		['< 2.4.1', '2.5.0', '2.3.1', '2.4.5', 'unclear'],
		['<= 3.0.3', '3.3.0', '3.1.0', '3.4.0', 'unclear'],
		['v3.2.2', 'v3.2.4', '3.1.0', '3.2.4', 'unclear'],
		['< 26.1.3, < 26.0.10', '26.1.3, 26.0.10', '26.1.0', '26.1.3', 'unclear'],
		['<=latest', '3.0.0', '2.9.0', '3.0.0', 'unclear'],
		['< 2.0', '2.0', 'nightly', '2.0', 'unclear'],
		// Unreadable, but already fixed or not fixed by this update
		['<=latest', '3.0.0', '3.0.0', '3.1.0', 'other'],
		['<=latest', '3.0.0', '2.8.0', '2.9.0', 'other'],
		['< 26.1.3, < 26.0.10', '26.1.3, 26.0.10', '26.2.0', '26.3.0', 'other']
	])('„%s“, behoben in „%s“, von %s auf %s: %s', (range, patched, from, to, verdict) => {
		expect(judge({ range, patched }, from, to)).toBe(verdict);
	});
});

describe('Lücken einer App', () => {
	const update = { title: 'Immich', repo: 'immich-app/immich', script: 'immich', from: '2.3.1', to: '2.6.3' };
	const entry = (id: string, change: Record<string, unknown> = {}, name = 'immich-server') => ({
		cve_id: id.startsWith('CVE') ? id : null, ghsa_id: id.startsWith('CVE') ? 'GHSA-xxxx-xxxx-xxxx' : id, html_url: `https://github.com/x/${id}`,
		cvss_severities: { cvss_v3: { score: 7.2 }, cvss_v4: null },
		vulnerabilities: [{ package: { name }, vulnerable_version_range: '< 2.5.0', patched_versions: '2.5.0' }], ...change
	});
	let answers: Record<string, () => Response | Promise<Response>>;
	const load = vi.fn((url: string | URL | Request) => Promise.resolve(answers[String(url)]?.() ?? new Response('', { status: 404 })));
	const first = `${GITHUB}/immich-app/immich/security-advisories?state=published&per_page=100`;
	const look = async (exploited: string[] | null = []) => {
		const service = createAdvisories(openDatabase(':memory:'), () => Promise.resolve(exploited), load as typeof fetch);
		expect(service.view(update)).toEqual({ state: 'checking' });
		await service.settled();
		return service.view(update) as Extract<SecurityInfo, { state: 'ready' }>;
	};
	beforeEach(() => {
		load.mockClear();
		answers = {};
	});

	it('zeigt geschlossene Lücken mit Score, ausgenutzte zuerst', async () => {
		answers[first] = () => Response.json([
			entry('CVE-2026-0001'),
			entry('GHSA-aaaa-bbbb-cccc', { cvss_severities: { cvss_v3: { score: 0 }, cvss_v4: { score: 6.3 } } }),
			entry('CVE-2026-0002', { cvss_severities: null })
		]);
		const info = await look(['CVE-2026-0002']);
		expect(info.changes[0]!.holes!.map(({ id, score, exploited }) => [id, score, exploited])).toEqual([
			['CVE-2026-0002', null, true], ['CVE-2026-0001', 7.2, false], ['GHSA-aaaa-bbbb-cccc', 6.3, false]
		]);
		expect(securityText(info)).toBe('Schließt 3 Lücken, höchster Score 7,2');
	});
	it('zählt Unklares getrennt und lässt andere Teile des Projekts weg', async () => {
		answers[first] = () => Response.json([entry('CVE-2026-0001', {}, 'golang.org/x/oauth2'), entry('CVE-2026-0002', {}, '@immich/cli'), entry('CVE-2026-0003', { withdrawn_at: '2026-01-01' })]);
		const info = await look();
		expect(info.app).toEqual({ unclear: 1, silent: false });
		expect(securityText(info)).toBe('Schließt keine bekannten Lücken. 1 weitere Meldung ist unklar');
	});
	it('ohne Meldungen ist es unbekannt und nie „keine Lücke“', async () => {
		answers[first] = () => Response.json([]);
		const info = await look();
		expect(info).toMatchObject({ app: { silent: true }, changes: [{ holes: null }], offline: false });
		expect(securityText(info)).toBe('Unbekannt, welche Lücken das schließt');
	});
	it('ohne Antwort ist es unbekannt, und GitHub wird nicht gleich wieder gefragt', async () => {
		answers[first] = () => new Response('', { status: 403 });
		expect(await look()).toMatchObject({ offline: true, app: { silent: false }, changes: [{ holes: null }] });
		expect(load).toHaveBeenCalledTimes(1);
	});
	it('liest alle Seiten, aber nur von GitHub', async () => {
		const second = 'https://api.github.com/repositories/1/security-advisories?after=x';
		answers[first] = () => Response.json([entry('CVE-2026-0001')], { headers: { link: `<${second}>; rel="next"` } });
		answers[second] = () => Response.json([entry('CVE-2026-0002')], { headers: { link: '<https://boese.example/>; rel="next"' } });
		expect((await look()).changes[0]!.holes).toHaveLength(2);
		expect(load).toHaveBeenCalledTimes(2);
	});
});
