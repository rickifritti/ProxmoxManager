// Brings the app to the latest release, or to the latest beta if that is chosen in the app. If the new version does not start, the
// old one comes back, together with its database.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { get } from 'node:https';
import { basename, join } from 'node:path';
import process from 'node:process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { KEYS, readKeys, SIGNATURE, signedSums, SUMS } from './signature.mjs';
import { texts } from './texts.mjs';

const ASSET = 'proxmoxmanager-linux-amd64.tar.gz';
const DB_FILES = ['app.db', 'app.db-wal', 'app.db-shm'];
/** The app makes this file in its folder. Only its existence counts, so nothing from the app is read here. */
const BETA_FILE = 'beta-channel';
/**
 * 1.4.0 or 1.4.0-beta.1, see app/src/lib/version.ts. A beta is older than its final version.
 * @param {string} version
 */
const parse = (version) => /^v?(\d+)\.(\d+)\.(\d+)(?:-beta\.([1-9]\d*))?$/.exec(version)?.slice(1).map((part) => (part === undefined ? Infinity : Number(part))) ?? null;
/** @param {string} version */
const isBeta = (version) => version.includes('-');

/**
 * A problem that the update names itself. `kept` is how the app remembers texts, see app/src/lib/i18n/kept.ts.
 * @typedef {string | { text: string[], values: Kept[] }} Kept
 */
class Problem extends Error {
	/**
	 * @param {keyof typeof texts.en.problems} key
	 * @param {Kept[]} values
	 */
	constructor(key, ...values) {
		const kept = { text: ['version', 'container', key], values };
		super(explain(kept, 'en'));
		this.key = key;
		this.kept = kept;
	}
}
/**
 * Everything else, such as what a command says, stays as it is.
 * @param {unknown} error
 * @returns {Kept}
 */
const toKept = (error) => (error instanceof Problem ? error.kept : error instanceof Error ? error.message : String(error));
/**
 * @param {Kept} kept
 * @param {string} language
 * @returns {string}
 */
export function explain(kept, language) {
	if (typeof kept === 'string') return kept;
	const problems = /** @type {Record<string, string | ((...values: string[]) => string)>} */ (wordsOf(language).problems);
	const text = problems[kept.text.at(-1) ?? ''] ?? '';
	return typeof text === 'string' ? text : text(...kept.values.map((value) => explain(value, language)));
}
/** @param {string} language */
const wordsOf = (language) => (Object.hasOwn(texts, language) ? texts[/** @type {keyof typeof texts} */ (language)] : texts.en);
/**
 * Chosen at the installation. Up to v1.0.0 there was only German, and nothing was written down.
 * @param {string} conf
 */
function chosenLanguage(conf) {
	const file = join(conf, 'language');
	return existsSync(file) ? readFileSync(file, 'utf8').trim() : 'de';
}

/**
 * True if a is newer than b
 * @param {string} a
 * @param {string} b
 */
export function isNewer(a, b) {
	const [x, y] = [parse(a), parse(b)];
	if (!x || !y) throw new Problem('unknownVersion', x ? b : a);
	const at = x.findIndex((part, index) => part !== y[index]);
	return at >= 0 && Number(x[at]) > Number(y[at]);
}

const defaults = {
	base: '/opt/proxmoxmanager',
	conf: '/etc/proxmoxmanager',
	data: '/var/lib/proxmoxmanager',
	api: 'https://api.github.com',
	web: 'https://github.com',
	/** @type {(command: string, ...args: string[]) => string} */
	run: (command, ...args) => execFileSync(command, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }),
	/**
	 * Resolves once the app answers, or rejects after a minute.
	 * @type {(conf: string) => Promise<void>}
	 */
	healthy: async (conf) => {
		const ca = readFileSync(join(conf, 'certs/ca.crt'));
		const port = /^PORT=(\d+)$/m.exec(readFileSync(join(conf, 'env'), 'utf8'))?.[1] ?? 443;
		const ask = () =>
			/** @type {Promise<void>} */ (new Promise((resolve, reject) => {
				const request = get({ host: '127.0.0.1', port, path: '/login', ca, agent: false, timeout: 5_000 }, (response) => {
					response.resume();
					if (response.statusCode === 200) resolve();
					else reject(new Problem('answer', String(response.statusCode)));
				});
				request.on('timeout', () => request.destroy(new Problem('noAnswer')));
				request.on('error', reject);
			}));
		for (let tries = 1; ; tries++) {
			try {
				return await ask();
			} catch (error) {
				if (tries >= 30) throw error;
				await new Promise((resolve) => setTimeout(resolve, 2_000));
			}
		}
	},
	/** @type {(text: string) => void} */
	say: (text) => console.log(text),
	/**
	 * Tells the app how far it is.
	 * @type {(state: 'running' | 'done' | 'failed', change: { step?: string, to?: string, message?: Kept }) => void}
	 */
	report: () => {}
};

/**
 * Keeps the last step in a file that the app may read, but not write.
 * @param {string} file
 * @returns {typeof defaults.report}
 */
export function reportTo(file) {
	/** @type {Record<string, unknown>} */
	let last = {};
	return (state, change) => {
		last = { ...last, ...change, state, at: Math.floor(Date.now() / 1000) };
		writeFileSync(`${file}.neu`, JSON.stringify(last), { mode: 0o644 });
		renameSync(`${file}.neu`, file);
	};
}

/** @param {string} url */
async function load(url) {
	const response = await fetch(url, { headers: { 'user-agent': 'proxmoxmanager-update' }, signal: AbortSignal.timeout(300_000) });
	if (response.status === 404) throw new Problem('noRelease');
	if (response.status === 403 || response.status === 429) throw new Problem('limit');
	if (!response.ok || !response.body) throw new Problem('github', String(response.status));
	return { response, body: response.body };
}

/**
 * null if there is no such file.
 * @param {string} url
 */
async function loadSmall(url) {
	try {
		return Buffer.from(await (await load(url)).response.arrayBuffer());
	} catch (error) {
		if (error instanceof Problem && error.key === 'noRelease') return null;
		throw error;
	}
}

/**
 * @param {string} url
 * @param {string} target
 */
async function download(url, target) {
	const hash = createHash('sha256');
	const { body } = await load(url);
	await pipeline(
		Readable.fromWeb(/** @type {import('node:stream/web').ReadableStream} */ (body)),
		async function* (source) {
			for await (const chunk of source) {
				hash.update(chunk);
				yield chunk;
			}
		},
		createWriteStream(target)
	);
	return hash.digest('hex');
}

/**
 * The tag of the newest release. GitHub itself never names a beta as the latest one.
 * @param {string} url of the project
 * @param {boolean} beta
 */
async function newestTag(url, beta) {
	if (!beta) {
		const tag = String((await (await load(`${url}/releases/latest`)).response.json()).tag_name);
		if (!parse(tag) || isBeta(tag)) throw new Problem('tag', tag);
		return tag;
	}
	/** @type {{ tag_name: unknown, draft?: boolean, prerelease?: boolean }[]} */
	const list = await (await load(`${url}/releases?per_page=50`)).response.json();
	const tags = list.filter(({ draft }) => !draft).filter(({ tag_name: tag, prerelease }) => parse(String(tag)) && (!prerelease || isBeta(String(tag)))).map(({ tag_name: tag }) => String(tag));
	if (tags.length === 0) throw new Problem('noRelease');
	return tags.reduce((best, tag) => (isNewer(tag, best) ? tag : best));
}

/**
 * Returns the version that runs afterwards. Throws if the update did not work.
 * @param {Partial<typeof defaults>} options
 */
export async function update(options = {}) {
	const { base, conf, data, api, web, run, healthy, say, report } = { ...defaults, ...options };
	const words = wordsOf(chosenLanguage(conf));
	const releases = join(base, 'releases');
	const current = join(base, 'current');
	/** @param {string} file */
	const read = (file) => readFileSync(file, 'utf8').trim();
	report('running', { step: 'download' });
	const oldVersion = read(join(current, 'VERSION'));
	const repo = read(join(conf, 'repo'));
	if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repo)) throw new Problem('repo', conf);

	const tag = await newestTag(`${api}/repos/${repo}`, existsSync(join(data, BETA_FILE)));
	const version = tag.replace(/^v/, '');
	if (!isNewer(version, oldVersion)) {
		say(words.current(oldVersion));
		report('done', { to: oldVersion });
		return oldVersion;
	}

	say(words.updating(oldVersion, version));
	report('running', { to: version });
	mkdirSync(releases, { recursive: true });
	const staging = join(releases, '.neu');
	const target = join(releases, version);
	const oldTarget = readlinkSync(current);
	rmSync(staging, { recursive: true, force: true });
	mkdirSync(staging);
	try {
		say(words.download);
		const folder = `${web}/${repo}/releases/download/${tag}`;
		const archive = join(releases, '.paket.tar.gz');
		try {
			// The keys of the version that runs now decide, not anything from the download.
			const keys = readKeys(read(join(current, 'container', KEYS)));
			const [sums, signature] = await Promise.all([SUMS, SIGNATURE].map((name) => loadSmall(`${folder}/${name}`)));
			const expected = sums && signature && signedSums({ sums, signature, keys, version })?.get(ASSET);
			if (!expected) throw new Problem('signature');
			if ((await download(`${folder}/${ASSET}`, archive)) !== expected) throw new Problem('checksum');
			run('tar', '-xzf', archive, '-C', staging, '--strip-components=1', '--no-same-owner');
		} finally {
			rmSync(archive, { force: true });
		}
		if (read(join(staging, 'VERSION')) !== version) throw new Problem('content');
		run(join(staging, 'node/bin/node'), '--version');
	} catch (error) {
		rmSync(staging, { recursive: true, force: true });
		throw error;
	}
	rmSync(target, { recursive: true, force: true });
	renameSync(staging, target);

	/** @param {string} to */
	const point = (to) => {
		rmSync(`${current}.neu`, { force: true });
		symlinkSync(to, `${current}.neu`);
		renameSync(`${current}.neu`, current);
		run('sh', join(current, 'container/apply.sh'));
		run('systemctl', 'daemon-reload');
	};
	const backup = join(data, 'backup');
	/** @type {(from: string, to: string) => void} */
	const copy = (from, to) => {
		// cp -a keeps the owner, otherwise the app could not open its database.
		for (const file of DB_FILES) if (existsSync(join(from, file))) run('cp', '-a', join(from, file), join(to, file));
	};
	let saved = false;
	try {
		say(words.backup);
		report('running', { step: 'backup' });
		run('systemctl', 'stop', 'proxmoxmanager.service');
		rmSync(backup, { recursive: true, force: true });
		mkdirSync(backup, { mode: 0o700 });
		copy(data, backup);
		saved = true;
		report('running', { step: 'restart' });
		point(join('releases', version));
		run('systemctl', 'start', 'proxmoxmanager.service');
		report('running', { step: 'verify' });
		await healthy(conf);
	} catch (error) {
		say(words.back(version, oldVersion));
		report('running', { step: 'back' });
		run('systemctl', 'stop', 'proxmoxmanager.service');
		if (saved) {
			for (const file of DB_FILES) rmSync(join(data, file), { force: true });
			copy(backup, data);
		}
		point(oldTarget);
		try {
			// The new version may have crashed so often that systemd refuses any further start, also that of the old one.
			run('systemctl', 'reset-failed', 'proxmoxmanager.service');
		} catch { /* Then there was nothing to reset. */ }
		run('systemctl', 'start', 'proxmoxmanager.service');
		await healthy(conf);
		throw new Problem('back', oldVersion, toKept(error));
	}

	const keep = new Set([version, basename(oldTarget)]);
	for (const name of readdirSync(releases)) if (!keep.has(name)) rmSync(join(releases, name), { recursive: true, force: true });
	say(words.finished(version));
	report('done', {});
	/** @param {string} path */
	const helper = (path) => (existsSync(path) ? read(path) : '');
	const usesHelper = /^HELPERS=\S/m.test(readFileSync(join(conf, 'env'), 'utf8'));
	if (usesHelper && helper(join(releases, basename(oldTarget), 'helper.sha256')) !== helper(join(target, 'helper.sha256'))) {
		say(words.agent);
	}
	return version;
}

if (import.meta.main) {
	const report = process.env.STATUS_FILE ? reportTo(process.env.STATUS_FILE) : defaults.report;
	update({ report }).catch((error) => {
		report('failed', { message: toKept(error) });
		const language = chosenLanguage(defaults.conf);
		console.error(wordsOf(language).aborted(explain(toKept(error), language)));
		process.exitCode = 1;
	});
}
