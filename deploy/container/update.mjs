// Brings the app to the latest release. If the new version does not start, the
// old one comes back, together with its database.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { get } from 'node:https';
import { basename, join } from 'node:path';
import process from 'node:process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const ASSET = 'proxmoxmanager-linux-amd64.tar.gz';
const DB_FILES = ['app.db', 'app.db-wal', 'app.db-shm'];
/** @param {string} version */
const parse = (version) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number) ?? null;

/**
 * True if a is newer than b
 * @param {string} a
 * @param {string} b
 */
export function isNewer(a, b) {
	const [x, y] = [parse(a), parse(b)];
	if (!x || !y) throw new Error(`Unbekannte Version: ${x ? b : a}`);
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
					else reject(new Error(`Antwort ${response.statusCode}`));
				});
				request.on('timeout', () => request.destroy(new Error('keine Antwort')));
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
	 * @type {(state: 'running' | 'done' | 'failed', change: { step?: string, to?: string, message?: string }) => void}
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
	if (response.status === 404) throw new Error('Auf GitHub gibt es kein passendes Release, oder das Projekt ist nicht öffentlich.');
	if (response.status === 403 || response.status === 429) throw new Error('GitHub lässt gerade keine weiteren Anfragen zu. Versuche es in einer Stunde noch einmal.');
	if (!response.ok || !response.body) throw new Error(`GitHub antwortet mit ${response.status}.`);
	return { response, body: response.body };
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
 * Returns the version that runs afterwards. Throws if the update did not work.
 * @param {Partial<typeof defaults>} options
 */
export async function update(options = {}) {
	const { base, conf, data, api, web, run, healthy, say, report } = { ...defaults, ...options };
	const releases = join(base, 'releases');
	const current = join(base, 'current');
	/** @param {string} file */
	const read = (file) => readFileSync(file, 'utf8').trim();
	report('running', { step: 'download' });
	const oldVersion = read(join(current, 'VERSION'));
	const repo = read(join(conf, 'repo'));
	if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repo)) throw new Error(`${conf}/repo ist ungültig.`);

	const { tag_name: tag } = await (await load(`${api}/repos/${repo}/releases/latest`)).response.json();
	const version = parse(String(tag))?.join('.');
	if (!version) throw new Error(`Das neueste Release hat keine gültige Version: ${tag}`);
	if (!isNewer(version, oldVersion)) {
		say(`ProxmoxManager ist aktuell (${oldVersion}).`);
		report('done', { to: oldVersion });
		return oldVersion;
	}

	say(`Update von ${oldVersion} auf ${version}`);
	report('running', { to: version });
	mkdirSync(releases, { recursive: true });
	const staging = join(releases, '.neu');
	const target = join(releases, version);
	const oldTarget = readlinkSync(current);
	rmSync(staging, { recursive: true, force: true });
	mkdirSync(staging);
	try {
		say('Herunterladen und prüfen …');
		const url = `${web}/${repo}/releases/download/${tag}/${ASSET}`;
		const archive = join(releases, '.paket.tar.gz');
		try {
			const expected = (await (await load(`${url}.sha256`)).response.text()).trim().split(/\s+/)[0];
			if ((await download(url, archive)) !== expected) throw new Error('Die Prüfsumme stimmt nicht. Es wurde nichts geändert.');
			run('tar', '-xzf', archive, '-C', staging, '--strip-components=1', '--no-same-owner');
		} finally {
			rmSync(archive, { force: true });
		}
		if (read(join(staging, 'VERSION')) !== version) throw new Error('Das Paket enthält eine andere Version. Es wurde nichts geändert.');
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
		say('Datenbank sichern und neu starten …');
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
		say(`Version ${version} startet nicht. Zurück auf ${oldVersion} …`);
		report('running', { step: 'back' });
		run('systemctl', 'stop', 'proxmoxmanager.service');
		if (saved) {
			for (const file of DB_FILES) rmSync(join(data, file), { force: true });
			copy(backup, data);
		}
		point(oldTarget);
		run('systemctl', 'start', 'proxmoxmanager.service');
		await healthy(conf);
		throw new Error(`Das Update hat nicht geklappt, Version ${oldVersion} läuft wieder. Ursache: ${error instanceof Error ? error.message : error}. Mehr zeigt: journalctl -u proxmoxmanager -n 50`);
	}

	const keep = new Set([version, basename(oldTarget)]);
	for (const name of readdirSync(releases)) if (!keep.has(name)) rmSync(join(releases, name), { recursive: true, force: true });
	say(`Fertig. ProxmoxManager ${version} läuft.`);
	report('done', {});
	/** @param {string} path */
	const helper = (path) => (existsSync(path) ? read(path) : '');
	const usesHelper = /^HELPERS=\S/m.test(readFileSync(join(conf, 'env'), 'utf8'));
	if (usesHelper && helper(join(releases, basename(oldTarget), 'helper.sha256')) !== helper(join(target, 'helper.sha256'))) {
		say('Der Update-Helfer hat sich auch geändert. Die Befehle für jeden Proxmox-Host findest du in ProxmoxManager unter „Einstellungen“ > „Update-Helfer“.');
	}
	return version;
}

if (import.meta.main) {
	const report = process.env.STATUS_FILE ? reportTo(process.env.STATUS_FILE) : defaults.report;
	update({ report }).catch((error) => {
		report('failed', { message: error.message });
		console.error(`Abbruch: ${error.message}`);
		process.exitCode = 1;
	});
}
