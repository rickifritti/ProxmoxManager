import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { agentFindings, deadline, goFindings, isNewer, nodeFindings, npmFindings, report, run } from '../../../deploy/check-components.mjs';
import { goComponents, makeSbom, npmComponents } from '../../../deploy/sbom.mjs';

describe('Prüfung der Bausteine', () => {
	const release = (version: string, security = false) => ({ version, security });
	const schedule = { v24: { end: '2028-04-30' } };
	const node = (current: string, today = '2026-12-27') => nodeFindings(current, [release('v26.3.0', true), release('v24.10.0'), release('v24.9.1', true), release('v24.9.0')], schedule, today);

	it('vergleicht Versionen nach Zahlen', () => {
		expect([isNewer('v24.10.0', 'v24.9.9'), isNewer('go1.26.2', 'go1.26.12'), isNewer('v1.2.3', 'v1.2.3')]).toEqual([true, false, false]);
	});
	it('Node.js: Es zählt, ob seitdem Lücken geschlossen wurden', () => {
		expect(node('v24.10.0')).toEqual([]);
		expect(node('v24.9.1')).toMatchObject([{ todo: false, text: 'v24.10.0 ist verfügbar, ohne Sicherheitslücken zu schließen' }]);
		// The one with the fix is not the newest.
		expect(node('v24.9.0')).toMatchObject([{ todo: true, text: 'v24.10.0 ist verfügbar und schließt Sicherheitslücken' }]);
		expect(node('v24.10.0', '2028-04-30')).toMatchObject([{ todo: true, text: 'wird seit 2028-04-30 nicht mehr gepflegt' }]);
		expect(() => node('v24.11.0')).toThrow();
		expect(() => nodeFindings('v24.9.0', [release('v24.9.0')], {}, '2026-12-27')).toThrow();
	});
	it('Go: neuere Version nur als Hinweis, ohne Pflege als Aufgabe', () => {
		const list = [{ version: 'go1.27.5', stable: true }, { version: 'go1.26.12', stable: true }];
		expect(goFindings('go1.26.12', list)).toEqual([]);
		expect(goFindings('go1.26.9', list)).toMatchObject([{ todo: false, text: 'go1.26.12 ist verfügbar' }]);
		expect(goFindings('go1.25.20', list)).toMatchObject([{ todo: true, text: 'wird nicht mehr gepflegt' }]);
		expect(() => goFindings('go1.26.9', [])).toThrow();
	});
	it('npm: jede Lücke einmal, eine Fehlermeldung ist kein gutes Ergebnis', () => {
		const hole = { name: 'a', title: 'Schlimm', url: 'https://github.com/advisories/GHSA-1', severity: 'high' };
		const vulnerabilities = { a: { via: [hole] }, b: { via: ['a'] }, c: { via: ['a', hole] } };
		expect(npmFindings({ vulnerabilities, metadata: {} })).toEqual([{ part: 'npm: a', text: 'Schlimm', todo: true, severity: 'high', url: hole.url }]);
		expect(npmFindings({ vulnerabilities: {}, metadata: {} })).toEqual([]);
		for (const broken of [null, {}, { message: 'ENOTFOUND' }]) expect(() => npmFindings(broken)).toThrow();
	});
	it('Agent: unterscheidet Lücken von einem Abbruch', () => {
		const stdout = '=== Symbol Results ===\n\nVulnerability #1: GO-2026-1234\n    Something in\n    net/http\n  More info: https://pkg.go.dev/vuln/GO-2026-1234\n';
		expect(agentFindings({ status: 0, stdout: 'No vulnerabilities found.', stderr: '' })).toEqual([]);
		expect(agentFindings({ status: 1, stdout, stderr: 'exit status 3\n' })).toEqual([{ part: 'Update Agent (Go)', text: 'Something in net/http', todo: true, url: 'https://pkg.go.dev/vuln/GO-2026-1234' }]);
		expect(() => agentFindings({ status: 1, stdout: '', stderr: 'dial tcp: no such host\nexit status 1\n' })).toThrow();
		expect(() => agentFindings({ status: 1, stdout: '', stderr: 'exit status 3\n' })).toThrow();
	});
	it('wartet auf ein Programm, ohne alles andere anzuhalten', async () => {
		let ticks = 0;
		const timer = setInterval(() => ticks++, 20);
		expect(await run('sh', ['-c', 'sleep 0.4; echo da; exit 3'], {})).toEqual({ status: 3, stdout: 'da\n', stderr: '' });
		clearInterval(timer);
		expect(ticks).toBeGreaterThan(3);
		await expect(run('gibt-es-nicht', [], {})).rejects.toThrow();
		await expect(run('sleep', ['5'], { timeout: 50 })).rejects.toThrow();
	});
	it('sagt nie „keine Lücken“, wenn etwas nicht geprüft ist', () => {
		expect(report([], [])).toContain('Keine bekannten Lücken.');
		const text = report([{ part: 'x', text: 'a | b', todo: true, severity: 'critical' }], ['Go: 503']);
		expect(text).toContain('| x | a \\| b | critical | innerhalb von 7 Tagen |');
		expect(text).toContain('- Go: 503');
		expect(report([], ['Go: 503'])).not.toContain('Keine bekannten Lücken');
	});
	it('nennt dieselben Fristen wie SECURITY.md, in beiden Sprachen', () => {
		const policy = readFileSync('../SECURITY.de.md', 'utf8');
		expect(policy).toContain(`| Kritisch oder schon ausgenutzt | ${deadline('critical')} |`);
		expect(policy).toContain(`| Hoch | ${deadline('high')} |`);
		const english = readFileSync('../SECURITY.md', 'utf8');
		const days = (severity: string) => /\d+/.exec(deadline(severity))![0];
		expect(english).toContain(`| Critical or already exploited | within ${days('critical')} days |`);
		expect(english).toContain(`| High | within ${days('high')} days |`);
		expect([deadline('moderate'), deadline('low')]).toEqual(['mit dem nächsten Release', 'mit dem nächsten Release']);
	});
});

describe('Liste der Bausteine', () => {
	const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as Parameters<typeof npmComponents>[0];
	const mod = readFileSync('../helper/go.mod', 'utf8');
	const make = () => makeSbom({ version: '1.3.1', node: 'v24.24.0', lock, mod });

	it('ist vollständig und jedes Mal gleich', () => {
		const sbom = make();
		expect(JSON.stringify(sbom)).toBe(JSON.stringify(make()));
		const names = sbom.components.map(({ name }) => name);
		for (const name of ['node', 'stdlib', 'svelte', '@sveltejs/kit', 'uqr']) expect(names).toContain(name);
		const refs = sbom.components.map((entry) => entry['bom-ref']);
		expect(new Set(refs).size).toBe(refs.length);
		const locked = Object.entries(lock.packages).filter(([path, entry]) => path && !entry.link).map(([path, entry]) => `${path.split('node_modules/').at(-1)}@${entry.version}`);
		expect(npmComponents(lock).map(({ name, version }) => `${name}@${version}`).sort()).toEqual([...new Set(locked)].sort());
	});
	it('schreibt Namen und Prüfsummen, wie das Format es will', () => {
		const [entry] = npmComponents({ packages: { '': { version: '1.0.0' }, 'node_modules/x/node_modules/@a/b': { version: '2.0.0', integrity: 'sha512-AAH/', license: 'MIT' } } });
		expect(entry).toEqual({ type: 'library', 'bom-ref': 'pkg:npm/%40a/b@2.0.0', name: '@a/b', version: '2.0.0', purl: 'pkg:npm/%40a/b@2.0.0', hashes: [{ alg: 'SHA-512', content: '0001ff' }], licenses: [{ license: { id: 'MIT' } }] });
	});
	it('nimmt auch Go-Module auf, falls der Agent einmal welche nutzt', () => {
		const names = (content: string) => goComponents(content).map(({ purl }) => purl);
		expect(names(mod)).toEqual([expect.stringMatching(/^pkg:golang\/stdlib@1\.\d+\.\d+$/)]);
		expect(names('module x\n\ntoolchain go1.26.12\n\nrequire golang.org/x/sys v0.1.0\n\nrequire (\n\tgithub.com/a/b v1.2.3\n\tgithub.com/c/d v0.0.1 // indirect\n)\n')).toEqual([
			'pkg:golang/stdlib@1.26.12', 'pkg:golang/golang.org/x/sys@v0.1.0', 'pkg:golang/github.com/a/b@v1.2.3', 'pkg:golang/github.com/c/d@v0.0.1'
		]);
		expect(() => goComponents('module x')).toThrow();
	});
	it('entsteht auch für eine Beta', () => {
		const make = (version: string) => spawnSync('node', ['../deploy/sbom.mjs', version, 'v24.24.0'], { encoding: 'utf8' });
		expect(JSON.parse(make('1.4.0-beta.1').stdout)).toMatchObject({ metadata: { component: { version: '1.4.0-beta.1' } } });
		expect(make('1.4.0-rc.1').status).toBe(1);
	});
	it('liegt bei jedem Release', () => {
		expect(readFileSync('../deploy/build-release.sh', 'utf8')).toContain('node deploy/sbom.mjs "$VERSION" "$NODE" > "$OUT/proxmoxmanager-sbom.cdx.json"');
	});
});
