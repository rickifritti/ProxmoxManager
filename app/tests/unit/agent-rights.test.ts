import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { agentDoes, agentReads, sortPrivileges } from '../../src/lib/agent-rights.ts';

const code = readdirSync('../helper')
	.filter((file) => file.endsWith('.go') && !file.endsWith('_test.go'))
	.map((file) => readFileSync(`../helper/${file}`, 'utf8'))
	.join('\n');
const shown = [...Object.values(agentDoes), ...Object.values(agentReads)].flat();
/** The programs with their first word, for example "pct snapshot" */
const calls = (commands: string[]) => [...new Set(commands)].sort();

describe('Was der Agent darf', () => {
	it('nennt jedes Programm, das er auf dem Host starten kann, und kein anderes', () => {
		const allowed = [...code.matchAll(/^\t\t"([a-z-]+)": +"\/usr\/s?bin\//gm)].map((match) => match[1]!);
		expect(allowed.length).toBeGreaterThan(5);
		expect(calls(shown.map((command) => command.split(' ')[0]!))).toEqual(calls(allowed));
	});
	it('nennt jeden Befehl von pct', () => {
		const used = [...code.matchAll(/"pct", "([a-z]+)"/g)].map((match) => match[1]!);
		expect(calls(shown.flatMap((command) => /^pct (\w+)/.exec(command)?.[1] ?? []))).toEqual(calls(used));
	});
	it('verspricht nur, was im Agent steht', () => {
		for (const part of ['"--remove", "0"', '"apt-get", "-s", "dist-upgrade"', 'journalctl -q -n 200', 'tail -n 200', '/usr/bin/update', 'systemctl list-units', 'upgrade || exit']) expect(code).toContain(part);
		// On the host, apt only loads its lists and pretends.
		const onHost = [...code.matchAll(/"apt-get", (.*?)\)/g)].map((match) => match[1]!);
		expect(onHost).toHaveLength(2);
		for (const call of onHost) expect(call).toMatch(/"update"$|^"-s"/);
	});
	it('trennt Rechte, die die App nicht braucht', () => {
		expect(sortPrivileges(['Datastore.Audit', 'Sys.Modify', 'VM.Audit'])).toEqual({ used: ['VM.Audit', 'Datastore.Audit'], more: ['Sys.Modify'] });
		expect(sortPrivileges([])).toEqual({ used: [], more: [] });
	});
});
