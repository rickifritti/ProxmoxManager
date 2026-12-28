import { execFileSync } from 'node:child_process';
import { sign } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readKeys, signedSums } from '../../../deploy/container/signature.mjs';
import { compareReleases, listSums, makeKey, openKey, publishFlags, versionOf } from '../../../deploy/sign.mjs';
import { isReleaseKey } from '../../src/lib/helper-commands.ts';

const PASSPHRASE = 'vier Wörter für den Test';
const { file, publicKey } = makeKey(PASSPHRASE);

describe('Schlüssel und Signatur', () => {
	it('gibt den Schlüssel nur mit der Passphrase heraus', () => {
		expect(isReleaseKey(publicKey)).toBe(true);
		expect(openKey(file, PASSPHRASE).asymmetricKeyType).toBe('ed25519');
		expect(() => openKey(file, `${PASSPHRASE} `)).toThrow();
		const secret = openKey(file, PASSPHRASE).export({ format: 'der', type: 'pkcs8' }).toString('base64');
		expect(file).not.toContain(secret.slice(-40));
	});
	it('nimmt nur, was zum Schlüssel und zur Version passt', () => {
		const sum = 'ab'.repeat(32);
		const sums = Buffer.from(`ProxmoxManager 1.3.0\n${sum}  paket.tar.gz\n`);
		const signature = sign(null, sums, openKey(file, PASSPHRASE));
		const good = { sums, signature, keys: [publicKey], version: '1.3.0' };
		expect(signedSums(good)).toEqual(new Map([['paket.tar.gz', sum]]));
		const other = makeKey(PASSPHRASE).publicKey;
		expect(signedSums({ ...good, keys: [other, publicKey] })).not.toBeNull();
		expect(signedSums({ ...good, keys: [other] })).toBeNull();
		expect(signedSums({ ...good, keys: [] })).toBeNull();
		expect(signedSums({ ...good, version: '1.4.0' })).toBeNull();
		expect(signedSums({ ...good, signature: Buffer.alloc(0) })).toBeNull();
		expect(signedSums({ ...good, sums: Buffer.from(`${sums}x`) })).toBeNull();
	});
	it('veröffentlicht eine Beta nie als neueste Version', () => {
		expect(versionOf('v1.4.0-beta.1')).toBe('1.4.0-beta.1');
		expect(publishFlags('1.4.0-beta.1')).toEqual(['--draft=false', '--prerelease', '--latest=false']);
		expect(versionOf('v1.4.0')).toBe('1.4.0');
		expect(publishFlags('1.4.0')).toEqual(['--draft=false', '--prerelease=false', '--latest']);
		for (const wrong of ['1.4.0', 'v1.4', 'v1.4.0-beta', 'v1.4.0-beta.0', 'v1.4.0-rc.1', 'v1.4.0-beta.1;ls']) expect(versionOf(wrong)).toBeUndefined();
	});
	it('liest die Schlüssel ohne die Kommentare', () => {
		expect(readKeys(`# Hinweis\n${publicKey}\n\n`)).toEqual([publicKey]);
	});
});

describe('Vergleich mit dem Paket von GitHub', () => {
	let dir: string;
	const at = (...parts: string[]) => join(dir, ...parts);
	beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'pm-sign-'))));
	afterEach(() => rmSync(dir, { recursive: true, force: true }));
	const PACKAGE = 'app.tar.gz';
	/** A release with one package. `level` packs the same content differently. */
	function release(name: string, level: number, change: (root: string) => void = () => {}) {
		const root = at(`${name}-inhalt`);
		mkdirSync(join(root, 'app/build'), { recursive: true });
		writeFileSync(join(root, 'app/server.js'), 'start()');
		const packed = gzipSync('Text '.repeat(500), { level });
		writeFileSync(join(root, 'app/build/a.js.gz'), packed);
		writeFileSync(join(root, 'app/build/adapter-node.js'), `JSON.parse("{\\"gz\\":${packed.length},\\"br\\":7}")`);
		symlinkSync('server.js', join(root, 'app/link'));
		change(root);
		mkdirSync(at(name));
		execFileSync('tar', ['-czf', at(name, PACKAGE), '-C', root, 'app'], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
		writeFileSync(at(name, 'install.sh'), 'echo');
		const sum = listSums(at(name), '1.0.0').toString().split('\n').find((line) => line.endsWith(PACKAGE));
		writeFileSync(at(name, `${PACKAGE}.sha256`), `${sum}\n`);
	}
	const compare = () => {
		mkdirSync(at('arbeit'));
		return compareReleases(at('github'), at('hier'), at('arbeit'));
	};

	it('stört sich nicht daran, wie etwas gepackt ist', () => {
		release('github', 1);
		release('hier', 9);
		expect(readFileSync(at('github', PACKAGE)).equals(readFileSync(at('hier', PACKAGE)))).toBe(false);
		expect(compare()).toEqual([]);
	});
	it.each<[string, (root: string) => void, string]>([
		['geänderte Datei', (root) => writeFileSync(join(root, 'app/server.js'), 'böse()'), 'app/server.js'],
		['geänderten Inhalt einer gepackten Datei', (root) => writeFileSync(join(root, 'app/build/a.js.gz'), gzipSync('böse')), 'app/build/a.js.gz'],
		['zusätzliche Datei', (root) => writeFileSync(join(root, 'app/neu.js'), ''), 'app/neu.js'],
		['fehlende Datei', (root) => rmSync(join(root, 'app/server.js')), 'app/server.js'],
		['andere Rechte', (root) => chmodSync(join(root, 'app/server.js'), 0o755), 'app/server.js'],
		['anderen Link', (root) => (rmSync(join(root, 'app/link')), symlinkSync('/etc/passwd', join(root, 'app/link'))), 'app/link']
	])('findet eine %s', (_name, change, path) => {
		release('github', 9, change);
		release('hier', 9);
		expect(compare()).toEqual([`${PACKAGE}: ${path}`]);
	});
	it('findet Unterschiede neben den Paketen', () => {
		release('github', 9);
		release('hier', 9);
		writeFileSync(at('github/install.sh'), 'böse');
		writeFileSync(at('github/mehr.sh'), '');
		writeFileSync(at('github', `${PACKAGE}.sha256`), 'x');
		expect(compare()).toEqual([`${PACKAGE}.sha256`, 'install.sh', 'mehr.sh']);
	});
	it('unterschreibt alles, was installiert wird', () => {
		release('github', 9);
		const sums = listSums(at('github'), '1.0.0').toString();
		expect(sums).toMatch(new RegExp(`^ProxmoxManager 1\\.0\\.0\n[0-9a-f]{64}  ${PACKAGE.replaceAll('.', '\\.')}\n[0-9a-f]{64}  install\\.sh\n$`));
	});
});
