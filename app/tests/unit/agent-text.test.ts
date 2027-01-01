import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { show } from '../../src/lib/i18n/kept.ts';
import { detailText, translateLog } from '../../src/lib/server/helper/agent-text.ts';
import { withLanguage } from '../../src/lib/server/language.ts';

const english = (text: string) => withLanguage('en', () => translateLog(text));
const detail = (text: string) => withLanguage('en', () => show(detailText(text)));

const folder = new URL('../../../helper/', import.meta.url);
const code = readdirSync(folder)
	.filter((name) => name.endsWith('.go') && !name.endsWith('_test.go'))
	.map((name) => readFileSync(new URL(name, folder), 'utf8'))
	.join('\n');
const all = (pattern: RegExp) => [...code.matchAll(pattern)].map((match) => match.slice(1));
/** What the format of Go could become */
const filled = (format: string) => format.replace(/%\.1f/g, '45.2').replace(/%d/g, '90').replace(/%[sv]/g, 'x1').replaceAll('%%', '%');

describe('Zeilen des Agents', () => {
	it('kennt jede feste Zeile aus dem Go-Code, und auf Deutsch bleibt sie gleich', () => {
		const reasons = all(/return keep\("\w+", "([^"]+)"\)/g).map(([text]) => text!);
		const answers = all(/return "(Der Dienst antwortet[^"]*)"( \+)?/g).map(([text, more]) => `${text}${more ? '200 OK' : ''}`);
		const said = all(/log\.Say\((.+)\)\n/g).flatMap(([given]) => {
			if (given === 'answer') return answers;
			const text = filled(/"([^"]+)"/.exec(given!)![1]!);
			if (given!.endsWith('+ text')) return reasons.map((reason) => text + reason);
			return [/" \+ /.test(given!) ? `${text}x1` : text];
		});
		expect(reasons).toHaveLength(3);
		expect(answers).toHaveLength(1);
		expect(new Set(said).size).toBeGreaterThan(18);
		const lines = [...said.map((text) => `== ${text}`), ...all(/line = "(Das [^"]+)"/g).map(([text]) => text!)];
		for (const line of lines) {
			expect(translateLog(line), line).toBe(line);
			// The only line that is the same in both languages
			if (line !== '== Snapshot x1') expect(english(line), line).not.toBe(line);
			expect(english(line)).not.toMatch(/[äöüß]|\b(Der|Die|Das|Kein|mit|von|nach)\b/);
		}
	});
	it('kennt die Details, die der Agent selbst schreibt', () => {
		const written = [...all(/fail\("\w+", "([^"]+)"/g), ...all(/fmt\.Errorf\("(%s antwortet[^"]+)"/g), ...all(/"(%s: Daten [^"]+)"/g)]
			.map(([format]) => filled(format!))
			.filter((text) => /[äöüß]|\b(fehlt|nicht|Daten|antwortet)\b/.test(text));
		expect(written.length).toBeGreaterThan(4);
		for (const text of written) {
			expect(show(detailText(text)), text).toBe(text);
			expect(detail(text), text).not.toBe(text);
		}
	});
	it('nimmt Werte mit und lässt fremde Ausgaben in Ruhe', () => {
		expect(english('== Prüfen\n== Thin-Pool pve/data: Daten 45.2 %, Metadaten 24.0 %\n== Snapshot vor-update-20261221-1000\nPrüfen\n  Merging of volume finished.\n\n')).toBe(
			'== Check\n== Thin pool pve/data: data 45.2%, metadata 24.0%\n== Snapshot vor-update-20261221-1000\nPrüfen\n  Merging of volume finished.\n\n'
		);
		expect(english('== Snapshot löschen: vor-update-1')).toBe('== Delete snapshot: vor-update-1');
		// Only agents before v1.4.0 write this line, but it is still in their logs.
		expect(english('== Der Dienst antwortet, sein Zertifikat ist selbst signiert')).toBe('== The service responds, its certificate is self-signed');
		expect(english('== $& (.+?) {}')).toBe('== $& (.+?) {}');
		expect(detail('not_answering: http://192.168.1.20:8096 antwortet mit 502 Bad Gateway')).toBe('not_answering: http://192.168.1.20:8096 responds with 502 Bad Gateway');
		expect(detail('Exit-Code 1: E: Unable to locate package')).toBe('Exit-Code 1: E: Unable to locate package');
	});
});
