// Signs a release on the own computer. The key never gets to GitHub.
//   node deploy/sign.mjs key               makes the key, only once
//   node deploy/sign.mjs release v1.2.3    checks, signs and publishes the draft from GitHub
//   node deploy/sign.mjs release v1.2.3-beta.1    the same, but only for those who want betas
import { execFileSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, scryptSync, sign } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { KEYS, readKeys, SIGNATURE, signedSums, SUMS } from './container/signature.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const REPO = 'rickifritti/undryx-server';
/** The name of the project is part of the package. Betas of v1.4.1 can still have the old one, GitHub leads from there to the new one. */
const REPO_NAMES = [REPO, 'rickifritti/ProxmoxManager'];
const KEY_FILE = process.env.RELEASE_KEY_FILE ?? join(homedir(), '.config/proxmoxmanager/release-key.json');
const PUBLIC_FILE = join(ROOT, 'deploy/container', KEYS);
const MIN_PASSPHRASE = 14;
/** Slow on purpose, against guessing the passphrase */
const COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 };

/** @param {import('node:crypto').KeyObject} key */
const publicOf = (key) => createPublicKey(/** @type {any} */ (key)).export({ format: 'der', type: 'spki' }).toString('base64');

/**
 * A new key. `file` is what gets stored, and only the passphrase opens it.
 * @param {string} passphrase
 */
export function makeKey(passphrase) {
	const { privateKey } = generateKeyPairSync('ed25519');
	const [salt, iv] = [randomBytes(16), randomBytes(12)];
	const cipher = createCipheriv('aes-256-gcm', scryptSync(passphrase, salt, 32, COST), iv);
	const data = Buffer.concat([cipher.update(privateKey.export({ format: 'der', type: 'pkcs8' })), cipher.final()]);
	const publicKey = publicOf(privateKey);
	const parts = { salt, iv, tag: cipher.getAuthTag(), data };
	const stored = Object.fromEntries(Object.entries(parts).map(([name, value]) => [name, value.toString('base64')]));
	return { publicKey, file: `${JSON.stringify({ about: 'Schlüssel für die Releases von ProxmoxManager, siehe docs/entwicklung.md', publicKey, ...stored }, null, '\t')}\n` };
}

/**
 * Throws if the passphrase is wrong.
 * @param {string} file
 * @param {string} passphrase
 */
export function openKey(file, passphrase) {
	const stored = JSON.parse(file);
	const [salt, iv, tag, data] = /** @type {const} */ (['salt', 'iv', 'tag', 'data']).map((name) => Buffer.from(String(stored[name]), 'base64'));
	if (!salt || !iv || !tag || !data) throw new Error('Incomplete');
	const decipher = createDecipheriv('aes-256-gcm', scryptSync(passphrase, salt, 32, COST), iv, { authTagLength: 16 });
	decipher.setAuthTag(tag);
	return createPrivateKey({ key: Buffer.concat([decipher.update(data), decipher.final()]), format: 'der', type: 'pkcs8' });
}

/** @param {Buffer} content */
const sha256 = (content) => createHash('sha256').update(content).digest('hex');

/**
 * What gets signed: the version, and the checksum of everything that is installed.
 * @param {string} dir
 * @param {string} version
 */
export function listSums(dir, version) {
	const names = readdirSync(dir).filter((name) => !name.endsWith('.tar.gz.sha256') && !name.startsWith(SUMS)).sort();
	// Installed versions look for exactly this line, so it keeps the old name of the app.
	return Buffer.from([`ProxmoxManager ${version}`, ...names.map((name) => `${sha256(readFileSync(join(dir, name)))}  ${name}`), ''].join('\n'));
}

/**
 * Packed files look different on another kind of processor. Then only what is in them counts.
 * @param {string} file
 */
function contentOf(file) {
	const content = readFileSync(file);
	if (file.endsWith('.gz')) return gunzipSync(content);
	if (file.endsWith('.br')) return brotliDecompressSync(content);
	// The list of the packed files with their sizes
	if (file.endsWith('/build/adapter-node.js')) return Buffer.from(content.toString('utf8').replace(/\\"(gz|br)\\":\d+/g, '$1'));
	return content;
}

/**
 * Names every file that is not the same in both folders.
 * @param {string} a
 * @param {string} b
 * @returns {string[]}
 */
export function differences(a, b, path = '') {
	const [x, y] = [a, b].map((root) => lstatSync(join(root, path), { throwIfNoEntry: false }));
	const kind = (/** @type {import('node:fs').Stats | undefined} */ stat) => stat && [stat.isDirectory(), stat.isFile(), stat.isSymbolicLink(), (stat.mode & 0o111) !== 0].join();
	if (!x || !y || kind(x) !== kind(y)) return [path];
	if (x.isDirectory()) {
		const names = new Set([a, b].flatMap((root) => readdirSync(join(root, path))));
		return [...names].sort().flatMap((name) => differences(a, b, join(path, name)));
	}
	if (x.isSymbolicLink()) return readlinkSync(join(a, path)) === readlinkSync(join(b, path)) ? [] : [path];
	return x.isFile() && contentOf(join(a, path)).equals(contentOf(join(b, path))) ? [] : [path];
}

/**
 * Compares the files of a release with the ones that were built here.
 * @param {string} published
 * @param {string} built
 * @param {string} work an empty folder
 */
export function compareReleases(published, built, work) {
	const names = [...new Set([published, built].flatMap((dir) => readdirSync(dir)))].sort();
	return names.flatMap((name) => {
		const [theirs, ours] = [join(published, name), join(built, name)];
		if (!existsSync(theirs) || !existsSync(ours)) return [name];
		if (name.endsWith('.tar.gz')) {
			/** @param {string} file @param {string} target */
			const unpack = (file, target) => {
				mkdirSync(target);
				execFileSync('tar', ['-xzf', file, '-C', target]);
				return target;
			};
			return differences(unpack(theirs, join(work, `${name}-1`)), unpack(ours, join(work, `${name}-2`))).map((path) => `${name}: ${path}`);
		}
		// Belongs to the package next to it, which may be packed differently.
		if (name.endsWith('.tar.gz.sha256')) {
			const packed = name.replace(/\.sha256$/, '');
			return readFileSync(theirs, 'utf8') === `${sha256(readFileSync(join(published, packed)))}  ${packed}\n` ? [] : [name];
		}
		return readFileSync(theirs).equals(readFileSync(ours)) ? [] : [name];
	});
}

/** @param {string} message @returns {never} */
function stop(message) {
	console.error(message);
	process.exit(1);
}

/**
 * Nothing of it is shown while typing.
 * @param {string} question
 * @returns {Promise<string>}
 */
function askSecret(question) {
	if (!process.stdin.isTTY) stop('Das geht nur in einem Terminal, weil es nach der Passphrase fragt.');
	process.stdout.write(question);
	const output = new Writable({ write: (_chunk, _encoding, done) => done() });
	const prompt = createInterface({ input: process.stdin, output, terminal: true });
	return new Promise((done) => {
		prompt.on('SIGINT', () => stop('\nAbgebrochen, es wurde nichts geändert.'));
		prompt.question('', (answer) => {
			prompt.close();
			process.stdout.write('\n');
			done(answer);
		});
	});
}

async function newKey() {
	if (existsSync(KEY_FILE)) stop(`Es gibt schon einen Schlüssel: ${KEY_FILE}`);
	if (existsSync(PUBLIC_FILE)) stop(`Es gibt schon einen öffentlichen Schlüssel: ${PUBLIC_FILE}\nWie ein neuer dazukommt, steht in docs/entwicklung.md.`);
	const passphrase = await askSecret(`Passphrase (mindestens ${MIN_PASSPHRASE} Zeichen, beim Tippen siehst du nichts): `);
	if (passphrase.length < MIN_PASSPHRASE) stop('Die Passphrase ist zu kurz.');
	if ((await askSecret('Noch einmal: ')) !== passphrase) stop('Die beiden Eingaben sind verschieden.');
	const { file, publicKey } = makeKey(passphrase);
	mkdirSync(dirname(KEY_FILE), { recursive: true, mode: 0o700 });
	writeFileSync(KEY_FILE, file, { mode: 0o600, flag: 'wx' });
	writeFileSync(PUBLIC_FILE, `# Public key of the releases. Updates without a signature that fits are refused.\n${publicKey}\n`);
	console.log(`
Fertig.

Geheim:      ${KEY_FILE}
Öffentlich:  ${PUBLIC_FILE}

Lege jetzt beides in deinen Passwortmanager:
  1. die Passphrase
  2. den ganzen Inhalt der geheimen Datei. So kommt er in die Zwischenablage:
     pbcopy < ${KEY_FILE}

Ohne beides kannst du nie wieder ein Update veröffentlichen, das die Apps annehmen.`);
}

/** @param {string} tag */
export const versionOf = (tag) => /^v(\d+\.\d+\.\d+(?:-beta\.[1-9]\d*)?)$/.exec(tag)?.[1];
/**
 * How `gh release edit` publishes it. A beta must never become the latest release, because everyone gets that one.
 * @param {string} version
 */
export const publishFlags = (version) => ['--draft=false', ...(version.includes('-') ? ['--prerelease', '--latest=false'] : ['--prerelease=false', '--latest'])];

/**
 * The project a package names, if it is one of ours.
 * @param {string} dir
 */
export function repoIn(dir) {
	const name = execFileSync('tar', ['-xzOf', join(dir, 'proxmoxmanager-linux-amd64.tar.gz'), 'proxmoxmanager/REPO'], { encoding: 'utf8' }).trim();
	if (!REPO_NAMES.includes(name)) stop(`Das Paket gehört zu einem fremden Projekt: ${name}`);
	return name;
}

/** @param {string} tag */
async function release(tag) {
	const version = versionOf(tag);
	if (!version) stop('Aufruf: node deploy/sign.mjs release v1.2.3');
	if (!existsSync(KEY_FILE)) stop(`Der Schlüssel fehlt: ${KEY_FILE}`);
	/** @param {string} command @param {string[]} args */
	const read = (command, ...args) => execFileSync(command, args, { cwd: ROOT, encoding: 'utf8' });
	const work = mkdtempSync(join(tmpdir(), 'proxmoxmanager-sign-'));
	process.on('exit', () => rmSync(work, { recursive: true, force: true }));
	const [source, published, unpacked] = [join(work, 'source'), join(work, 'published'), join(work, 'unpacked')];
	for (const dir of [source, published, unpacked]) mkdirSync(dir);

	if (JSON.parse(read('gh', 'release', 'view', tag, '-R', REPO, '--json', 'isDraft')).isDraft !== true) stop(`${tag} ist schon veröffentlicht. Unterschreiben geht nur vorher.`);
	console.log(`Entwurf von ${tag} herunterladen …`);
	read('gh', 'release', 'download', tag, '-R', REPO, '-D', published);
	for (const name of [SUMS, SIGNATURE]) rmSync(join(published, name), { force: true });

	console.log('Dasselbe hier bauen, das dauert etwa eine Minute …');
	read('git', 'archive', '-o', join(work, 'source.tar'), tag);
	execFileSync('tar', ['-xf', join(work, 'source.tar'), '-C', source]);
	/** @param {string} command @param {string[]} args @param {string} cwd */
	const build = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, GITHUB_REPOSITORY: repoIn(published) } });
	build('npm', ['ci', '--silent'], join(source, 'app'));
	build('sh', ['deploy/build-release.sh', version], source);
	const different = compareReleases(published, join(source, 'dist'), unpacked);
	if (different.length > 0) stop(`GitHub hat etwas anderes gebaut als dieser Computer. Nicht unterschrieben. Verschieden sind:\n${different.slice(0, 20).join('\n')}`);
	console.log('Beides ist gleich.');

	const file = readFileSync(KEY_FILE, 'utf8');
	/** @type {import('node:crypto').KeyObject | undefined} */
	let key;
	for (let tries = 0; !key && tries < 3; tries++) {
		try {
			key = openKey(file, await askSecret(`Passphrase zum Unterschreiben von ${tag}: `));
		} catch {
			console.error('Die Passphrase stimmt nicht.');
		}
	}
	if (!key) stop('Nicht unterschrieben.');
	const keys = readKeys(readFileSync(join(source, 'deploy/container', KEYS), 'utf8'));
	if (publicOf(key) !== keys[0]) stop(`Dieser Schlüssel gehört nicht zu ${tag}.`);
	const sums = listSums(published, version);
	const signature = sign(null, sums, key);
	if (!signedSums({ sums, signature, keys, version })) stop('Die Signatur stimmt nicht.');
	writeFileSync(join(published, SUMS), sums);
	writeFileSync(join(published, SIGNATURE), signature);
	read('gh', 'release', 'upload', tag, join(published, SUMS), join(published, SIGNATURE), '-R', REPO, '--clobber');
	read('gh', 'release', 'edit', tag, '-R', REPO, ...publishFlags(version));
	console.log(`Fertig, ${tag} ist unterschrieben und veröffentlicht${version.includes('-') ? ', als Beta' : ''}.`);
}

if (import.meta.main) {
	const [command, tag = ''] = process.argv.slice(2);
	if (command === 'key') await newKey();
	else if (command === 'release') await release(tag);
	else stop('Aufruf: node deploy/sign.mjs key\n        node deploy/sign.mjs release v1.2.3');
}
