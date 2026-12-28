// The list of everything that a release is made of (SBOM), in the format CycloneDX.
//   node deploy/sbom.mjs 1.2.3 v24.0.0 > sbom.cdx.json
// Without a date or a random number: deploy/sign.mjs builds it again and compares.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const LICENSE = /^[A-Za-z0-9.+-]+$/;

/** @typedef {{ version?: string, integrity?: string, license?: string, link?: boolean }} Locked */

/** @param {string} name */
const npmUrl = (name) => name.replace(/^@/, '%40');

/**
 * Every npm package in the lock file. All of them take part in the build, but only some of them end up in the app.
 * @param {{ packages: Record<string, Locked> }} lock
 */
export function npmComponents(lock) {
	const found = new Map();
	for (const [path, { version, integrity, license, link }] of Object.entries(lock.packages)) {
		const name = path.split('node_modules/').at(-1);
		if (!path || !name || !version || link) continue;
		const purl = `pkg:npm/${npmUrl(name)}@${version}`;
		const [, sum] = /^sha512-([A-Za-z0-9+/=]+)$/.exec(integrity ?? '') ?? [];
		found.set(purl, {
			type: 'library', 'bom-ref': purl, name, version, purl,
			...(sum ? { hashes: [{ alg: 'SHA-512', content: Buffer.from(sum, 'base64').toString('hex') }] } : {}),
			...(license && LICENSE.test(license) ? { licenses: [{ license: { id: license } }] } : {})
		});
	}
	return [...found.values()];
}

/**
 * The Go version and the modules of the Update Agent.
 * @param {string} mod
 */
export function goComponents(mod) {
	const go = /^toolchain go(\S+)$/m.exec(mod)?.[1];
	if (!go) throw new Error('In helper/go.mod fehlt die Zeile „toolchain“');
	const modules = [...mod.matchAll(/^(?:require )?\s*([\w.-]+\.[\w.-]+\/\S+) (v\S+)/gm)].map(([, name = '', version = '']) => ({ name, version }));
	return [{ name: 'stdlib', version: go }, ...modules].map(({ name, version }) => {
		const purl = `pkg:golang/${name}@${version}`;
		return { type: 'library', 'bom-ref': purl, name, version, purl };
	});
}

/** @param {{ version: string, node: string, lock: { packages: Record<string, Locked> }, mod: string }} input */
export function makeSbom({ version, node, lock, mod }) {
	const nodeVersion = node.replace(/^v/, '');
	const nodePurl = `pkg:generic/node@${nodeVersion}`;
	const components = [
		{ type: 'platform', 'bom-ref': nodePurl, name: 'node', version: nodeVersion, purl: nodePurl, cpe: `cpe:2.3:a:nodejs:node.js:${nodeVersion}:*:*:*:*:*:*:*`, licenses: [{ license: { id: 'MIT' } }] },
		...goComponents(mod),
		...npmComponents(lock)
	];
	const purl = `pkg:github/rickifritti/ProxmoxManager@v${version}`;
	return {
		bomFormat: 'CycloneDX',
		specVersion: '1.6',
		version: 1,
		metadata: { component: { type: 'application', 'bom-ref': purl, name: 'ProxmoxManager', version, purl } },
		components: components.sort((a, b) => (a.purl < b.purl ? -1 : 1))
	};
}

if (import.meta.main) {
	const [version = '', node = ''] = process.argv.slice(2);
	if (!/^\d+\.\d+\.\d+(-beta\.[1-9]\d*)?$/.test(version) || !/^v\d+\.\d+\.\d+$/.test(node)) {
		console.error('Aufruf: node deploy/sbom.mjs 1.2.3 v24.0.0');
		process.exit(1);
	}
	const lock = JSON.parse(readFileSync(join(ROOT, 'app/package-lock.json'), 'utf8'));
	const mod = readFileSync(join(ROOT, 'helper/go.mod'), 'utf8');
	process.stdout.write(`${JSON.stringify(makeSbom({ version, node, lock, mod }), null, '\t')}\n`);
}
