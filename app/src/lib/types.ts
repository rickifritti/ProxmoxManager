import type { LogoName } from './service-marks.ts';

export type GuestType = 'lxc' | 'qemu';
export type GuestStatus = 'running' | 'stopped' | 'unknown';
export type PowerAction = 'start' | 'shutdown' | 'reboot' | 'stop';
export type Tone = 'good' | 'warn' | 'bad' | 'off' | 'unknown';

export interface Guest {
	vmid: number;
	type: GuestType;
	name: string;
	node: string;
	status: GuestStatus;
	/** Share of the assigned cores, 0..1 */
	cpu: number | null;
	cores: number | null;
	mem: number | null;
	maxMem: number | null;
	/** null when Proxmox cannot know it, which is the case for VMs */
	disk: number | null;
	maxDisk: number | null;
	uptime: number | null;
	tags: string[];
	lock: string | null;
	/** Only looked up for stopped guests. null means unknown. */
	autostart: boolean | null;
	/** Started and stopped by the cluster's high availability manager */
	ha: boolean;
}

export interface ClusterNode {
	name: string;
	online: boolean;
	cpu: number | null;
	cores: number | null;
	mem: number | null;
	maxMem: number | null;
	uptime: number | null;
}

export interface ThinPool {
	node: string;
	vg: string;
	name: string;
	size: number;
	used: number;
	metaSize: number;
	metaUsed: number;
}

export interface StorageInfo {
	name: string;
	/** null for storage shared between all nodes */
	node: string | null;
	type: string;
	content: string[];
	used: number | null;
	size: number | null;
	available: boolean;
	/** A node that can reach it. null if it is not available. */
	via: string | null;
}

/** Which storage in Proxmox stands for a thin pool */
export interface PoolStorage {
	storage: string;
	vg: string;
	pool: string;
	/** null: on all nodes */
	nodes: string[] | null;
}

export interface StoragePoint {
	/** Unix time in seconds */
	time: number;
	used: number;
}

/** When a storage will be full if it goes on like in the last weeks */
export type Forecast =
	| { kind: 'full'; days: number }
	/** Not within a year */
	| { kind: 'steady' }
	/** Too little is known */
	| { kind: 'unknown' };

export interface Attempt {
	/** Unix time in seconds */
	at: number;
	ok: boolean;
	/** Original message */
	error: string | null;
}

/** What the logs of Proxmox say about the backups and snapshots of one guest */
export interface BackupInfo {
	tone: Tone;
	label: string;
	last: Attempt | null;
	/** The newest one whose file still exists, as far as that is known. Unix time in seconds. */
	lastSuccess: number | null;
	/** The file of the newest successful backup is gone */
	missing: boolean;
	/** The last time a snapshot was made or tried. It may be deleted by now. */
	lastSnapshot: Attempt | null;
	/** The user wants no backup of this service */
	exempt: boolean;
	/** Just created and without a backup so far. That is only reported from then on. Unix time in seconds. */
	newUntil: number | null;
	running: boolean;
}

/** A backup job that failed before it reached any guest */
export interface FailedJob {
	node: string;
	at: number;
	error: string;
}

/** A scheduled backup in Proxmox */
export interface BackupJob {
	storage: string;
	/** null: runs on all nodes */
	node: string | null;
	/** Covers every guest except the excluded ones */
	all: boolean;
	vmids: number[];
	exclude: number[];
}

export interface Overview {
	clusterName: string | null;
	/** null when the host is not part of a cluster */
	quorate: boolean | null;
	nodes: ClusterNode[];
	guests: Guest[];
	pools: ThinPool[];
	/** Nodes whose thin pools could not be read */
	poolErrors: { node: string; detail: string }[];
	storages: StorageInfo[];
}

export interface Snapshot {
	name: string;
	createdAt: number | null;
	description: string;
}

/**
 * Why a snapshot is impossible: a folder of the host, or a disk on a storage that cannot do it, for
 * example NFS. null: it is possible, or not known.
 */
export type NoSnapshot = 'folder' | 'storage';

export interface GuestConfig {
	autostart: boolean;
	osType: string | null;
	unprivileged: boolean | null;
	/** Folders of the host. They are never part of a backup. */
	bindMounts: string[];
	/** Disks that Proxmox leaves out of every backup, for example "/data (mp0)" */
	unsavedDisks: string[];
	noSnapshot: NoSnapshot | null;
	nets: GuestNet[];
}

/** A network interface as it is set up in Proxmox */
export interface GuestNet {
	/** Name inside a container. VMs only have the name of the setting, such as net0. */
	name: string;
	mac: string | null;
	bridge: string | null;
	vlan: number | null;
	/** Only says that the filter is on for this interface. Rules are a different matter. */
	firewall: boolean;
	/** "dhcp", "manual" or a fixed address. null for VMs. */
	ip: string | null;
	ip6: string | null;
	gateway: string | null;
	/** Upper limit in MB/s */
	rate: number | null;
	connected: boolean;
}

/** What a running container says about its interface */
export interface GuestInterface {
	name: string;
	mac: string | null;
	addresses: string[];
}

export interface NodeDetails {
	cpuModel: string | null;
	sockets: number | null;
	cores: number | null;
	threads: number | null;
	load: number[];
	swap: number | null;
	maxSwap: number | null;
	/** System disk of the host */
	root: number | null;
	maxRoot: number | null;
	version: string | null;
	kernel: string | null;
}

export interface NodeInterface {
	name: string;
	type: string;
	active: boolean;
	addresses: string[];
	gateway: string | null;
	/** Physical ports of a bridge or bond */
	ports: string[];
	vlanAware: boolean;
	comment: string | null;
}

export type HistoryRange = 'hour' | 'day' | 'week';

export interface HistoryPoint {
	/** Unix time in seconds */
	time: number;
	cpu: number | null;
	mem: number | null;
	/** Bytes per second */
	netIn: number | null;
	netOut: number | null;
}

export type BackupChoice = 'snapshot' | 'backup' | 'none';

export interface ServiceSettings {
	displayName: string | null;
	icon: string | null;
	link: string | null;
	favorite: boolean;
	mayBeOff: boolean;
	/** Asked after an update. null means: use the link. */
	checkUrl: string | null;
	/** Never report that a backup is missing */
	noBackup: boolean;
}

export interface Service extends Guest {
	title: string;
	icon: string;
	/** Shown instead of the icon, unless another icon was chosen */
	logo: LogoName | null;
	link: string | null;
	favorite: boolean;
	mayBeOff: boolean;
	tone: Tone;
	stateLabel: string;
	/** The app runs in this guest, so it must never stop it */
	isOwn: boolean;
	/** Power action that is running right now */
	busy: PowerAction | null;
	/** What the user may do at the moment */
	actions: PowerAction[];
	/** null when this service cannot be updated by the app */
	update: UpdateInfo | null;
	/** Packages of the system. null when the app cannot update them. */
	os: OsInfo | null;
	/** An update or rollback that is running right now */
	updating: JobType | null;
}

/** Unclear always means unknown, never current. */
export type UpdateInfo =
	| { state: 'checking' }
	/** `caution`: what to know before the update, for example that it asks questions */
	| { state: 'available'; installed: string; latest: string; caution?: string }
	| { state: 'current'; installed: string; caution?: string }
	/** `byHand`: the update command does nothing for this app, so it is not offered. Says what is known about its version. */
	| { state: 'unknown'; reason: string; byHand?: 'available' | 'current' | 'unknown'; caution?: string };

/** An update of the app in the container, or of the packages of its system */
export type UpdateKind = 'app' | 'os';

/** Waiting packages of the system in a container. Unclear always means unknown, never current. */
export type OsInfo =
	| { state: 'checking' }
	| {
			state: 'available';
			name: string;
			packages: number;
			security: number;
			/** Names of packages that do not come from Debian or Ubuntu, often apps */
			other: string[];
	  }
	/** `checkedAt` in Unix time in seconds */
	| { state: 'current'; name: string; checkedAt: number }
	| { state: 'unknown'; reason: string };

/** The snapshot of an update that can still be undone */
export interface UpdateSnapshot {
	vmid: number;
	title: string;
	/** What was updated after it was made */
	kind: UpdateKind;
	/** Unix time in seconds */
	deleteAt: number;
	/** Why it could not be deleted */
	problem: Problem | null;
}

/** Waiting packages of a Proxmox host. The app only shows them, it never updates a host. */
export type HostOs =
	| { state: 'checking' }
	/** The helper is too old to look */
	| { state: 'outdated' }
	/** `enterprise`: the source of Proxmox that needs a subscription did not answer */
	| { state: 'unknown'; reason: string; enterprise: boolean }
	/** `kernel`: a new one is part of it. `incomplete`: there may be more packages. */
	| { state: 'available'; name: string; packages: number; security: number; kernel: boolean; incomplete: boolean; enterprise: boolean }
	/** `checkedAt` in Unix time in seconds */
	| { state: 'current'; name: string; checkedAt: number };

export interface HostUpdate {
	name: string;
	os: HostOs;
	/** A newer kernel is installed, but the host still runs with the old one */
	restart: boolean;
	/** null: not asked for, or nothing waits */
	security: SecurityInfo | null;
}

/** A known security hole that an update closes */
export interface ClosedHole {
	/** For example CVE-2025-15467, or the number at GitHub if there is no CVE */
	id: string;
	/** CVSS 3 from 0 to 10, or CVSS 4 if there is only that. null: unknown. */
	score: number | null;
	/** On the list of holes that are used for attacks */
	exploited: boolean;
	url: string;
}
/** Waiting packages that were built from the same source */
export interface PackageChange {
	title: string;
	packages: string[];
	/** null: the package is new */
	from: string | null;
	to: string;
	/** From the source for security updates */
	security: boolean;
	/** Does not come from Debian or Ubuntu */
	foreign: boolean;
	/** The program, for example "PHP", if its version stays the same and only the package is new */
	packedAgain: string | null;
	/** Belongs to the kernel. A container uses that of its host, so its holes do not count here. */
	kernel: boolean;
	/** null: unknown, which is not the same as none */
	holes: ClosedHole[] | null;
}
export type SecurityInfo =
	| { state: 'checking' }
	/** The helper is too old to list the packages */
	| { state: 'outdated' }
	| { state: 'failed' }
	| {
			state: 'ready';
			changes: PackageChange[];
			/** Packages that the helper has counted, but not listed */
			missing: number;
			/**
			 * Only for the update of an app. `unclear`: advisories that do not say clearly whether they concern
			 * this update. `silent`: the project has never published one.
			 */
			app?: { unclear: number; silent: boolean };
			exploitedKnown: boolean;
			/** Not everything could be asked */
			offline: boolean;
	  };

export type JobType = 'update' | 'rollback' | 'cleanup';
export type JobState = 'running' | 'done' | 'needs_input' | 'failed' | 'interrupted';
export type JobStep = 'check' | 'backup' | 'update' | 'restart' | 'rollback' | 'verify' | 'cleanup';

/** A job as the helper on the host keeps it. */
export interface HelperJob {
	id: string;
	type: JobType;
	/** Only says something about an update */
	kind: UpdateKind;
	/** Chosen by the app, so that the same order never runs twice */
	ref: string | null;
	/** For a cleanup: the update whose snapshot it deletes */
	target: string | null;
	vmid: number;
	backup: BackupChoice | null;
	state: JobState;
	step: JobStep;
	error: string | null;
	detail: string | null;
	/** Name of the snapshot, once it exists */
	snapshot: string | null;
	snapshotDeleted: boolean;
	backedUp: boolean;
	rolledBack: boolean;
	/** Why the helper did not undo the update by itself, although it should have */
	noRollback: string | null;
	verified: 'ok' | 'failed' | null;
	changes: { name: string; from: string; to: string }[];
	rebootRequired: boolean;
	/** How many packages of the system have changed */
	packages: number;
	/** The container was restarted after an update of its system */
	restarted: boolean;
	/** Unix time in seconds */
	startedAt: number;
	endedAt: number | null;
}

export interface Job extends HelperJob {
	node: string;
	problem: Problem | null;
}

export type BulkItemState = 'waiting' | 'running' | 'done' | 'needs_input' | 'failed' | 'interrupted' | 'skipped' | 'rolled_back';

export interface BulkItem {
	vmid: number;
	title: string;
	backup: BackupChoice;
	state: BulkItemState;
	/** Only while it is running, and once the helper has said so */
	step?: JobStep;
	/** Why it did not end well */
	problem: Problem | null;
	change: { from: string; to: string } | null;
	rebootRequired: boolean;
	/** Only for updates of the system */
	packages?: number;
	restarted?: boolean;
}

export type OnError = 'continue' | 'stop';

/** Several updates, one after the other. */
export interface BulkRun {
	id: string;
	kind: UpdateKind;
	onError: OnError;
	/** The schedule that started it. null: the user did. */
	schedule: string | null;
	/** The user wants it to stop after the current container */
	cancelled: boolean;
	/** Unix time in seconds */
	startedAt: number;
	endedAt: number | null;
	/** Why nothing is moving at the moment */
	note: string | null;
	items: BulkItem[];
}

export type Repeat = 'daily' | 'weekly' | 'monthly';

/** What a schedule does before each update. "service" takes the setting of each container. */
export type ScheduleBackup = BackupChoice | 'service';

/** When updates start on their own, and which ones */
export interface ScheduleSpec {
	kind: UpdateKind;
	repeat: Repeat;
	/** 1 is Monday. Only used if it repeats weekly. */
	weekday: number;
	/** 1 to 28. Only used if it repeats monthly. */
	monthday: number;
	/** "04:00", on the clock of `zone` */
	time: string;
	/** For example "Europe/Berlin". The container of the app itself often runs on UTC. */
	zone: string;
	/** null: every container with an update */
	vmids: number[] | null;
	backup: ScheduleBackup;
	onError: OnError;
	/** Undo an update of an app if the service does not answer afterwards. Only those with a snapshot. */
	autoRollback: boolean;
}

export interface ScheduleResult {
	/** Unix time in seconds */
	at: number;
	kind: 'started' | 'nothing' | 'missed' | 'done';
	text: string;
}

/**
 * "ok": everything was updated. "partly": something was left out or undone, but nothing is broken.
 * "nothing": there was nothing to update. "missed": it could not start.
 */
export type RunOutcome = 'ok' | 'partly' | 'failed' | 'nothing' | 'missed';

/** What a run of a schedule did with one container */
export type ScheduleRunItem = Pick<BulkItem, 'vmid' | 'title' | 'state' | 'change' | 'packages' | 'restarted'> & {
	/** Why it did not end well */
	problem: string | null;
};

/** One run of a schedule that is over */
export interface ScheduleRun {
	id: number;
	/** Unix time in seconds */
	at: number;
	outcome: RunOutcome;
	text: string;
	/** Empty if no container was touched, or if the run is from before the app kept them */
	items: ScheduleRunItem[];
}

export interface Schedule extends ScheduleSpec {
	id: string;
	enabled: boolean;
	/** Unix time in seconds. null while it is paused. */
	nextAt: number | null;
	last: ScheduleResult | null;
	/** Why it is due but has not started yet */
	waiting: string | null;
}

/** The update helper of one Proxmox host, for the page with the commands */
export interface HelperHost {
	name: string;
	/** Named in HELPERS */
	configured: boolean;
	/** Another host has the same token, as it was usual up to v1.2.1 */
	sharesToken: boolean;
	ip: string | null;
	/** "unknown": it answers, but its build cannot be compared */
	state: 'current' | 'outdated' | 'missing' | 'problem' | 'offline' | 'checking' | 'unknown';
	problem: Problem | null;
	/** It refuses the token or the address of the app */
	rejected?: boolean;
}

export interface HelpersView {
	hosts: HelperHost[];
	/** Address and VMID of the container of this app */
	appIp: string | null;
	ownVmid: number | null;
	/** Release of the app and the key it is signed with. null if it was not installed from one. */
	release: { version: string; key: string } | null;
}

/** Settings of a service that say: this is on purpose, so do not report it */
export type QuietKind = 'mayBeOff' | 'noBackup';

export interface AttentionItem {
	id: string;
	tone: 'warn' | 'bad';
	title: string;
	text: string;
	target: { kind: 'service'; vmid: number } | { kind: 'storage' } | { kind: 'backups' } | { kind: 'schedules' } | { kind: 'proxmox' };
	/** Set if the user can say right at the message that it is on purpose */
	quiet?: { kind: QuietKind; vmids: number[] };
}

export type TaskState = 'running' | 'ok' | 'warnings' | 'failed';

/** Something Proxmox does or did, no matter who started it. */
export interface Task {
	upid: string;
	node: string;
	type: string;
	/** null when the task is not about a single guest */
	vmid: number | null;
	user: string;
	/** Unix time in seconds */
	startedAt: number;
	endedAt: number | null;
	state: TaskState;
	/** Original result, for example "container did not stop" */
	result: string | null;
}

/** How the guests of a backup task went, by the UPID of the task */
export type TaskResults = Record<string, { vmid: number; ok: boolean; error: string | null }[]>;

/** A power action that was started in this app. */
export interface Operation {
	id: string;
	vmid: number;
	action: PowerAction;
	state: 'running' | 'done' | 'failed';
	/** Unix time in milliseconds */
	endedAt: number | null;
	problem: Problem | null;
	/** A way out, offered next to the error message */
	offer: PowerAction | null;
}

/** A failure explained in plain words. `detail` is the original message. */
export interface Problem {
	title: string;
	hint: string;
	detail: string;
}

/** "back" only happens if the new version did not start. */
export type SelfStep = 'download' | 'backup' | 'restart' | 'verify' | 'back';

/** An update of this app itself */
export interface SelfRun {
	/** "waiting": asked for, but not started yet */
	state: 'waiting' | 'running' | 'done' | 'failed';
	step: SelfStep;
	/** The version it leads to, as soon as it is known */
	to: string | null;
	/** Why it failed */
	message: string | null;
	/** Unix time in seconds */
	at: number;
}

export interface SelfUpdateView {
	version: string;
	/** Betas are offered too. */
	beta: boolean;
	/** Releases that are newer, newest first. The notes are Markdown. */
	newer: { version: string; notes: string; /** It brings a new helper, so the hosts need an update too. */ helper: boolean }[];
	/** The user does not want to hear about the newest one now. */
	later: boolean;
	/** When GitHub was last asked, Unix time in seconds */
	checkedAt: number | null;
	/** false if the system service is missing. Then only the command helps. */
	canStart: boolean;
	run: SelfRun | null;
}

export type Result<T> = { ok: true; value: T } | { ok: false; problem: Problem };
