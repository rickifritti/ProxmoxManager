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

export interface GuestConfig {
	autostart: boolean;
	osType: string | null;
	unprivileged: boolean | null;
	bindMounts: string[];
}

export type HistoryRange = 'hour' | 'day' | 'week';

export interface HistoryPoint {
	/** Unix time in seconds */
	time: number;
	cpu: number | null;
	mem: number | null;
}

export interface ServiceSettings {
	displayName: string | null;
	icon: string | null;
	link: string | null;
	favorite: boolean;
	mayBeOff: boolean;
}

export interface Service extends Guest {
	title: string;
	icon: string;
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
}

export interface AttentionItem {
	id: string;
	tone: 'warn' | 'bad';
	title: string;
	text: string;
	target: { kind: 'service'; vmid: number } | { kind: 'storage' } | { kind: 'proxmox' };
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

export type Result<T> = { ok: true; value: T } | { ok: false; problem: Problem };
