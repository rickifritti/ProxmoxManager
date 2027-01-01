import type { HelperJob, JobState, JobStep } from '../../types.ts';
import type { DemoHost, DemoScenario } from '../proxmox/demo.ts';
import { HelperError, type HelperContainer, type HelperHostSystem, type HelperOrder, type HelperPackage, type HelperSource, type HelperSystem } from './source.ts';

interface DemoApp {
	node: string;
	script: string;
	/** null: the installed version is not known */
	installed: string | null;
	retired?: boolean;
	/** How an update ends. Without it, everything goes well. */
	ends?: { code: number; line: string; breaks?: true } | 'silent';
}

/** Together these containers show every way an update can end. */
const apps: Record<number, DemoApp> = {
	101: { node: 'pve-1', script: 'adguard', installed: '0.107.69' },
	102: { node: 'pve-1', script: 'nginxproxymanager', installed: '2.13.4', ends: { code: 75, line: 'This update changes the Node.js major version. Run it interactively.' } },
	103: { node: 'pve-1', script: 'vaultwarden', installed: '1.35.1' },
	104: { node: 'pve-1', script: 'jellyfin', installed: null },
	105: { node: 'pve-1', script: 'grafana', installed: '12.3.0', ends: { code: 100, line: 'E: Unable to fetch some archives, maybe run apt-get update?', breaks: true } },
	201: { node: 'pve-2', script: 'paperless-ngx', installed: '2.20.1' },
	202: { node: 'pve-2', script: 'immich', installed: '2.3.1' },
	203: { node: 'pve-2', script: 'mealie', installed: '3.6.1' },
	205: { node: 'pve-2', script: 'uptimekuma', installed: '2.0.2', ends: 'silent' },
	302: { node: 'pve-3', script: 'forgejo', installed: null },
	303: { node: 'pve-3', script: 'postgresql', installed: null },
	304: { node: 'pve-3', script: 'freshrss', installed: '1.27.1', retired: true }
};

/** Packages from one source, which all get the same versions */
const from = (source: string, before: string, after: string, names: string[], security = false): HelperPackage[] =>
	names.map((name) => ({ name, from: before, to: after, security, foreign: false, source, sourceFrom: before, sourceTo: after }));

const openssl = from('openssl', '3.5.1-1', '3.5.4-1~deb13u2', ['libssl3t64', 'openssl'], true);
const curl = (...names: string[]) => from('curl', '8.14.1-2', '8.14.1-2+deb13u2', names, true);
const basics = [
	...from('systemd', '257.7-1', '257.9-1~deb13u1', ['libpam-systemd', 'libsystemd-shared', 'libsystemd0', 'systemd', 'systemd-sysv', 'udev']),
	...from('base-files', '13.8', '13.8+deb13u2', ['base-files']),
	...from('tzdata', '2025b-4', '2025b-4+deb13u1', ['tzdata'])
];
const libraries = [
	...from('gnutls28', '3.8.9-3', '3.8.9-3+deb13u1', ['libgnutls30t64']),
	...from('sqlite3', '3.46.1-7', '3.46.1-7+deb13u1', ['libsqlite3-0'])
];
const grafana: HelperPackage = { name: 'grafana', from: '12.3.0', to: '12.3.1', security: false, foreign: true, source: null, sourceFrom: null, sourceTo: null };

/** The same from the repository of a program, not from Debian */
const foreign = (...args: Parameters<typeof from>): HelperPackage[] => from(...args).map((entry) => ({ ...entry, foreign: true }));
const php = ['php8.4', 'php8.4-cli', 'php8.4-common', 'php8.4-curl', 'php8.4-fpm', 'php8.4-gmp', 'php8.4-intl', 'php8.4-mbstring', 'php8.4-sqlite3', 'php8.4-xml', 'php8.4-zip'];

/** Waiting packages of the system. A container that is missing here is up to date. */
const systems: Record<number, Partial<HelperSystem>> = {
	101: { supported: false },
	102: { list: [...basics, ...curl('libcurl4t64'), ...foreign('nodejs', '22.21.1-1nodesource1', '22.21.1-2nodesource1', ['nodejs'])] },
	105: { list: [...basics, ...libraries, ...openssl, ...from('sudo', '1.9.16p2-2', '1.9.16p2-3+deb13u1', ['sudo'], true), grafana] },
	202: {
		list: [
			...basics, ...libraries, ...openssl, ...curl('curl', 'libcurl4t64'),
			...from('libpng1.6', '1.6.48-1', '1.6.48-1+deb13u1', ['libpng16-16t64'], true),
			...from('glibc', '2.41-12', '2.41-12+deb13u1', ['libc-bin', 'libc6', 'locales']),
			...from('perl', '5.40.1-6', '5.40.1-6+deb13u1', ['perl', 'perl-base', 'perl-modules-5.40']),
			...from('bash', '5.2.37-2', '5.2.37-2+deb13u1', ['bash']),
			...foreign('nodejs', '22.11.0-1nodesource1', '22.13.1-1nodesource1', ['nodejs'])
		]
	},
	203: {
		name: 'Debian 12',
		list: [
			...from('systemd', '252.38-1~deb12u1', '252.39-1~deb12u1', ['libsystemd0', 'systemd', 'systemd-sysv', 'udev']),
			...from('base-files', '12.4+deb12u11', '12.4+deb12u12', ['base-files']),
			...from('tzdata', '2025b-0+deb12u1', '2025b-0+deb12u2', ['tzdata'])
		]
	},
	303: { name: 'Ubuntu 24.04', error: 'sources' },
	304: { list: [...basics, ...foreign('php8.4', '8.4.28-1+debsuryorg13.1+1', '8.4.29-2+debsuryorg13.1+1', php)] }
};

/** What apt says when it leaves out a package source. Such a container stays unclear, even after an update. */
const leftOut: Record<number, string> = {
	303: "E: Repository 'https://pakete.example.org/postgresql noble InRelease' changed its 'Label' value from '' to 'postgresql-noble'"
};

/** Waiting packages of the container that the app itself runs in */
export const demoOwnPackages: HelperPackage[] = [
	...from('base-files', '13.8', '13.8+deb13u2', ['base-files']),
	...from('tzdata', '2025b-4', '2025b-4+deb13u1', ['tzdata']),
	...libraries,
	...openssl
];

/** Packages that Proxmox builds itself */
const proxmox = (before: string | null, after: string, ...names: string[]): HelperPackage[] =>
	names.map((name) => ({ name, from: before, to: after, security: false, foreign: true, source: null, sourceFrom: null, sourceTo: null }));

/** Waiting packages of the hosts. A host that is missing here is up to date. */
const hostSystems: Record<string, Partial<HelperHostSystem>> = {
	'pve-1': {
		list: [
			...basics, ...openssl, ...curl('curl', 'libcurl4t64'),
			...from('sudo', '1.9.16p2-2', '1.9.16p2-3+deb13u1', ['sudo'], true),
			...proxmox('9.1.1', '9.1.4', 'pve-manager'),
			...proxmox('6.0.18', '6.1.0', 'pve-container'),
			...proxmox('10.1.2-3', '10.1.2-5', 'pve-qemu-kvm'),
			...proxmox('6.17.2-1', '6.17.4-1', 'proxmox-kernel-6.17'),
			...proxmox(null, '6.17.4-1', 'proxmox-kernel-6.17.4-1-pve-signed')
		]
	},
	'pve-2': { restart: true },
	'pve-3': { error: 'sources', incomplete: true, enterprise: true }
};

/** Stands in for GitHub. A missing entry means that it cannot be compared. */
export const demoReleases: Record<string, string> = {
	adguard: '0.107.71',
	nginxproxymanager: '2.13.5',
	vaultwarden: '1.35.1',
	grafana: '12.3.1',
	'paperless-ngx': '2.20.3',
	immich: '2.6.3',
	mealie: '3.8.0',
	uptimekuma: '2.0.2',
	freshrss: '1.28.0'
};

/** Where the apps come from. For Grafana it is not known, as in its real script. */
export const demoProjects: Record<string, string> = {
	nginxproxymanager: 'NginxProxyManager/nginx-proxy-manager',
	'paperless-ngx': 'paperless-ngx/paperless-ngx',
	immich: 'immich-app/immich',
	mealie: 'mealie-recipes/mealie'
};

interface DemoJob extends HelperJob {
	node: string;
	log: string;
}

export function createDemoHelper(host: DemoHost, getScenario: () => DemoScenario, speed = 1): HelperSource & { reset(): void } {
	const now = () => Math.floor(Date.now() / 1000);
	let jobs: DemoJob[] = [];
	const versions = new Map<number, string>();
	/** Containers whose system has been updated */
	const patched = new Set<number>();
	/** Jobs of an earlier demo case stop when this changes. */
	let round = 0;
	let counter = 0;

	const snapshotName = (at: number, prefix = 'vor-update') => {
		const local = new Date(at * 1000 - new Date(at * 1000).getTimezoneOffset() * 60_000);
		const stamp = local.toISOString().replace(/[-:]/g, '');
		return `${prefix}-${stamp.slice(0, 8)}-${stamp.slice(9, 13)}`;
	};
	const newJob = (node: string, vmid: number, type: HelperJob['type']): DemoJob => ({
		id: (0x1000 + counter++).toString(16).padStart(16, '0'), node, type, kind: 'app', ref: null, target: null, vmid, backup: null, state: 'running',
		step: 'check', error: null, detail: null, snapshot: null, snapshotDeleted: false, backedUp: false, rolledBack: false, noRollback: null, verified: null,
		changes: [], rebootRequired: false, packages: 0, restarted: false, startedAt: now(), endedAt: null, log: ''
	});
	function reset() {
		round++;
		versions.clear();
		patched.clear();
		const old = newJob('pve-1', 103, 'update');
		const kept = newJob('pve-2', 205, 'update');
		const keptAt = now() - 5 * 86_400;
		const keptName = snapshotName(keptAt);
		host.addSnapshot(205, keptName, keptAt);
		jobs = [
			{
				...kept, backup: 'snapshot', state: 'done', step: 'verify', verified: 'ok', snapshot: keptName, startedAt: keptAt,
				endedAt: keptAt + 95, changes: [{ name: 'uptimekuma', from: '2.0.1', to: '2.0.2' }],
				log: `== Prüfen\n== Snapshot ${keptName}\n== Update von uptimekuma\nUpdated successfully!\n== Der Dienst antwortet mit 200 OK\n`
			},
			{
				...old, backup: 'snapshot', state: 'done', step: 'verify', verified: 'ok', startedAt: now() - 262_000,
				endedAt: now() - 261_820, changes: [{ name: 'vaultwarden', from: '1.34.3', to: '1.35.1' }],
				log: `== Prüfen\n== Snapshot ${snapshotName(now() - 262_000)}\n== Update von vaultwarden\nUpdated successfully!\n== Der Dienst antwortet mit 200 OK\n`
			}
		];
	}
	reset();

	const has = (node: string) => getScenario() !== 'no-helper' && !(getScenario() === 'old-helper' && node === 'pve-3');

	function check(node: string) {
		if (!has(node)) throw new HelperError('missing', `No entry for ${node} in HELPERS`);
		if (getScenario() === 'wrong-token' && node === 'pve-2') throw new HelperError('auth', '192.168.1.12:8010: 401 wrong_token', 'wrong_token');
		if (getScenario() === 'node-offline' && node === 'pve-3') {
			throw new HelperError('unreachable', '192.168.1.13:8010: EHOSTUNREACH');
		}
	}

	async function run(job: DemoJob, order: HelperOrder) {
		const mine = round;
		const app = apps[job.vmid];
		const say = async (line: string, seconds = 0.5) => {
			await new Promise((resolve) => setTimeout(resolve, (seconds * 1000) / speed));
			if (mine !== round) throw new Error('reset');
			job.log += `${line}\n`;
		};
		const end = (state: JobState, error: string | null = null, detail: string | null = null) =>
			Object.assign(job, { state, error, detail, endedAt: now() });
		const step = (name: JobStep) => (job.step = name);

		await say('== Prüfen');
		if (order.type === 'cleanup') {
			if (job.vmid === 302) return end('failed', 'locked', 'backup');
			step('cleanup');
			await say(`== Snapshot löschen: ${job.snapshot}`);
			host.removeSnapshot(job.vmid, job.snapshot!);
			for (const other of jobs) if (other.id === order.job) other.snapshotDeleted = true;
			return end('done');
		}
		if (!host.isRunning(job.vmid)) return end('failed', 'not_running', 'Der Container läuft nicht');
		if (order.type === 'update') {
			if (job.vmid === 302) return end('failed', 'locked', 'backup');
			const share = host.poolShare(job.node) * 100;
			await say(`== Thin-Pool pve/data: Daten ${share.toFixed(1)} %, Metadaten 24.0 %`);
			if (share >= order.poolLimit) {
				return end('failed', 'pool_full', `pve/data: Daten ${share.toFixed(1)} %, Metadaten 24.0 %, Grenze ${order.poolLimit} %`);
			}
			const isOs = order.kind === 'os';
			if (isOs && systems[job.vmid]?.supported === false) return end('failed', 'os_unsupported', 'alpine');
			if (!isOs && app?.retired) return end('failed', 'retired_source', 'git.community-scripts.org in /usr/bin/update');

			step('backup');
			if (order.backup === 'snapshot') {
				const name = snapshotName(now(), isOs ? 'vor-os-update' : 'vor-update');
				await say(`== Snapshot ${name}`);
				await say(`  Logical volume "snap_vm-${job.vmid}-disk-0_${name}" created.`, 1);
				host.addSnapshot(job.vmid, name);
				job.snapshot = name;
			} else if (order.backup === 'backup') {
				await say(`== Backup nach ${order.storage}`);
				for (const line of ['starting new backup job', 'creating vzdump archive', 'archive file size: 412MB', 'Backup job finished successfully']) {
					await say(`INFO: ${line}`, 0.8);
				}
				job.backedUp = true;
			} else await say('== Ohne Sicherung');

			step('update');
			if (isOs) {
				const packages = patched.has(job.vmid) ? 0 : (systems[job.vmid]?.list?.length ?? 0);
				await say(`== OS-Update von ${app?.script}`);
				if (leftOut[job.vmid]) await say(leftOut[job.vmid]!);
				await say('Reading package lists...', 1);
				await say(`${packages} upgraded, 0 newly installed, 0 to remove and 0 not upgraded.`);
				for (let i = 1; i <= Math.min(packages, 4); i++) await say(`Setting up package-${i} ...`);
				job.packages = packages;
				if (!leftOut[job.vmid]) patched.add(job.vmid);
				if (packages > 10) {
					step('restart');
					await say('== Neustart, damit alle Programme die neuen Pakete nutzen', 1);
					job.restarted = true;
				}
				return verify();
			}
			await say(`== Update von ${app?.script}`);
			for (const line of ['Checking for update', 'Stopping Service', 'Stopped Service', 'Backing up Configuration', 'Backup completed', 'Deploying new release']) {
				await say(line, 0.6);
			}
			if (typeof app?.ends === 'object') {
				await say(app.ends.line);
				if (order.autoRollback && order.checkUrl) {
					step('verify');
					await say(`== Funktionscheck: ${order.checkUrl}`);
					if (app.ends.breaks) return undo(order.checkUrl);
					await say('== Nicht zurückgerollt: Der Dienst läuft trotzdem', 1);
					job.noRollback = 'still_running';
				}
				return app.ends.code === 75
					? end('needs_input', 'needs_input', app.ends.line)
					: end('failed', 'update_failed', `Exit-Code ${app.ends.code}: ${app.ends.line}`);
			}
			await say('Starting Service');
			await say('Updated successfully!');
			const from = versions.get(job.vmid) ?? app?.installed;
			const to = app && demoReleases[app.script];
			if (app && from && to && from !== to) {
				versions.set(job.vmid, to);
				job.changes = [{ name: app.script, from, to }];
			}
		} else {
			step('rollback');
			await say(`== Zurückrollen auf ${job.snapshot}`);
			await say('  Merging of volume finished.', 1.5);
			versions.delete(job.vmid);
			patched.delete(job.vmid);
			for (const other of jobs) if (other.id === order.job) other.rolledBack = true;
		}

		return verify();

		async function undo(checkUrl: string) {
			job.verified = 'failed';
			await say('', 2);
			step('rollback');
			await say(`== Der Dienst läuft nicht. Automatisch zurück auf ${job.snapshot}`);
			await say('  Merging of volume finished.', 1.5);
			job.rolledBack = true;
			await say('== Der Dienst antwortet mit 200 OK', 1);
			end('failed', 'rolled_back', `not_answering: Get "${checkUrl}": connect: connection refused`);
		}
		async function verify() {
		step('verify');
		if (order.type === 'cleanup' || !order.checkUrl) await say('== Kein Funktionscheck, weil keine Adresse eingetragen ist');
		else {
			await say(`== Funktionscheck: ${order.checkUrl}`);
			if (order.type === 'update' && app?.ends === 'silent') {
				await say('', 2);
				job.verified = 'failed';
				return end('failed', 'not_answering', `Get "${order.checkUrl}": connect: connection refused`);
			}
			await say('== Der Dienst antwortet mit 200 OK', 1);
			job.verified = 'ok';
		}
		if (job.kind === 'os' && leftOut[job.vmid]) return end('failed', 'sources_failed', 'apt-get update: nicht alle Paketquellen haben geantwortet');
		end('done');
		}
	}

	return {
		reset,
		has,
		address: (node) => (has(node) ? `192.168.1.${10 + Number(node.at(-1))}` : null),
		// As after an update from an older version
		sharesToken: () => getScenario() === 'old-helper',
		async build(node) {
			check(node);
			return getScenario() === 'old-helper' && node === 'pve-2' ? null : 'demo';
		},
		async containers(node) {
			check(node);
			return Object.entries(apps)
				.filter(([vmid, app]) => app.node === node && host.isRunning(Number(vmid)))
				.map(([vmid, { script, installed, retired }]): HelperContainer => {
					const version = versions.get(Number(vmid)) ?? installed;
					return { vmid: Number(vmid), error: null, script, retired: retired ?? false, versions: version ? { [script]: version } : {}, ...(getScenario() === 'old-helper' && node === 'pve-2' ? { os: null, packages: null } : { os: 'debian', packages: {} }) };
				});
		},
		async systems(node) {
			check(node);
			return Object.entries(apps)
				.filter(([vmid, app]) => app.node === node && host.isRunning(Number(vmid)))
				.map(([key]): HelperSystem => {
					const vmid = Number(key);
					const { list = [], ...own } = patched.has(vmid) ? { name: systems[vmid]?.name ?? 'Debian 13' } : (systems[vmid] ?? {});
					const waiting = list ?? [];
					return {
						vmid, supported: true, name: 'Debian 13', error: null, checkedAt: now() - 3_600,
						packages: waiting.length,
						security: waiting.filter((entry) => entry.security).length,
						other: waiting.filter((entry) => entry.foreign).map((entry) => entry.name),
						list: getScenario() === 'old-helper' && node === 'pve-2' ? null : waiting,
						...own
					};
				});
		},
		async hostSystem(node) {
			check(node);
			if (getScenario() === 'old-helper' && node === 'pve-2') throw new HelperError('refused', '404', 'outdated');
			const own = hostSystems[node] ?? {};
			const list = own.list ?? [];
			return {
				supported: true, name: 'Debian 13', error: null, checkedAt: now() - 3_600, incomplete: false, enterprise: false, restart: false,
				packages: list.length,
				security: list.filter((entry) => entry.security).length,
				other: [],
				...own,
				list
			};
		},
		async backupFiles(node) {
			check(node);
			return { complete: true, files: host.backupFiles(node) };
		},
		async containerLog(node, vmid) {
			check(node);
			if (!host.isRunning(vmid)) throw new HelperError('refused', '409 log_stopped', 'log_stopped');
			const name = apps[vmid]?.script ?? 'app';
			const lines: [secondsAgo: number, text: string][] = [
				[86_400, 'systemd[1]: Starting apt-daily.service - Daily apt download activities...'],
				[86_390, 'systemd[1]: Finished apt-daily.service - Daily apt download activities.'],
				[7_260, `${name}[214]: Lost connection to the database, retrying in 5 seconds`],
				[7_255, `${name}[214]: Connection to the database restored`],
				[3_600, 'CRON[1893]: (root) CMD (cd / && run-parts --report /etc/cron.hourly)'],
				[45, `${name}[214]: GET / 200 in 12 ms`],
				[3, `${name}[214]: GET /api/health 200 in 2 ms`]
			];
			return lines.map(([ago, text]) => `${new Date((now() - ago) * 1000).toISOString().slice(0, 19)}+00:00 ${text}\n`).join('');
		},
		async jobs(node) {
			check(node);
			return jobs.filter((job) => job.node === node).map((job) => ({ ...job })).reverse();
		},
		async log(node, id, from) {
			check(node);
			const job = jobs.find((entry) => entry.id === id && entry.node === node);
			if (!job) throw new HelperError('refused', '404 unknown_job', 'unknown_job');
			return { text: job.log.slice(from), next: job.log.length, running: job.state === 'running' };
		},
		async start(node, order) {
			check(node);
			const ref = order.type === 'update' ? (order.ref ?? null) : null;
			const known = ref && jobs.find((job) => job.ref === ref);
			if (known) return { ...known };
			if (jobs.some((job) => job.node === node && job.state === 'running')) {
				throw new HelperError('refused', '409 busy', 'busy');
			}
			const job = newJob(node, order.vmid, order.type);
			if (order.type === 'update') Object.assign(job, { kind: order.kind ?? 'app', backup: order.backup, ref });
			else {
				const update = jobs.find((entry) => entry.id === order.job && entry.vmid === order.vmid && !entry.snapshotDeleted);
				if (!update?.snapshot) throw new HelperError('refused', '400 invalid job', 'invalid');
				job.snapshot = update.snapshot;
				if (order.type === 'cleanup') job.target = update.id;
			}
			jobs.push(job);
			run(job, order).catch(() => undefined);
			return { ...job };
		}
	};
}
