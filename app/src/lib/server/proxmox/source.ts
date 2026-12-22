import type {
	BackupJob,
	Guest,
	GuestConfig,
	GuestInterface,
	GuestStatus,
	HistoryPoint,
	HistoryRange,
	NodeDetails,
	NodeInterface,
	Overview,
	PoolStorage,
	PowerAction,
	Problem,
	Snapshot,
	StoragePoint,
	Task
} from '../../types.ts';

export type GuestRef = Pick<Guest, 'vmid' | 'type' | 'node'>;

/** All the app reads from and asks of Proxmox. Implemented by real.ts and demo.ts. */
export interface ProxmoxSource {
	overview(): Promise<Overview>;
	config(guest: GuestRef): Promise<GuestConfig>;
	snapshots(guest: GuestRef): Promise<Snapshot[]>;
	/** Empty for VMs: only the guest agent knows, and the token may not ask it */
	interfaces(guest: GuestRef): Promise<GuestInterface[]>;
	history(guest: GuestRef, range: HistoryRange): Promise<HistoryPoint[]>;
	node(name: string): Promise<NodeDetails>;
	nodeNetwork(name: string): Promise<NodeInterface[]>;
	nodeHistory(name: string, range: HistoryRange): Promise<HistoryPoint[]>;
	/** VMIDs that are not part of any backup job */
	withoutBackupJob(): Promise<Set<number>>;
	/** Enabled backup jobs that name a storage */
	backupJobs(): Promise<BackupJob[]>;
	/** Current status, without the delay of up to ten seconds that overview() has */
	status(guest: GuestRef): Promise<Pick<Guest, 'uptime'> & { status: GuestStatus }>;
	/** Running tasks and the latest finished ones, newest first */
	tasks(): Promise<Task[]>;
	task(node: string, upid: string): Promise<Pick<Task, 'state' | 'result'>>;
	/** Everything a host has done since then, newest first. Goes back further than tasks(). */
	nodeTasks(node: string, since: number): Promise<Task[]>;
	/** The first 500 lines, or all of them */
	taskLog(node: string, upid: string, all?: boolean): Promise<string[]>;
	poolStorages(): Promise<PoolStorage[]>;
	/** The last 30 days */
	storageHistory(node: string, storage: string): Promise<StoragePoint[]>;
	/** Starts the action and returns the UPID of its task */
	power(guest: GuestRef & Pick<Guest, 'ha'>, action: PowerAction): Promise<string>;
}

export type ProxmoxErrorKind =
	| 'unreachable'
	| 'certificate'
	| 'auth'
	| 'forbidden'
	| 'timeout'
	| 'node'
	| 'other';

const explanations: Record<ProxmoxErrorKind, { title: string; hint: string }> = {
	unreachable: {
		title: 'Proxmox ist nicht erreichbar',
		hint: 'Prüfe, ob die Hosts eingeschaltet sind und im Netz antworten.'
	},
	certificate: {
		title: 'Das Zertifikat von Proxmox ist nicht vertrauenswürdig',
		hint: 'Hinterlege die CA deines Clusters. Die Anleitung steht in docs/installation.md.'
	},
	auth: {
		title: 'Proxmox lehnt den API-Token ab',
		hint: 'Der Token ist falsch, abgelaufen oder gelöscht. Lege ihn neu an.'
	},
	forbidden: {
		title: 'Dem API-Token fehlen Rechte',
		hint: 'Nötig sind VM.Audit, Sys.Audit und Datastore.Audit, zum Steuern auch VM.PowerMgmt.'
	},
	timeout: {
		title: 'Proxmox antwortet zu langsam',
		hint: 'Die Hosts sind vielleicht stark ausgelastet. Versuche es gleich noch einmal.'
	},
	node: {
		title: 'Der Host antwortet nicht',
		hint: 'Der Cluster ist da, aber dieser eine Host ist nicht erreichbar.'
	},
	other: {
		title: 'Proxmox meldet einen Fehler',
		hint: 'Die Originalmeldung hilft bei der Suche nach der Ursache.'
	}
};

export class ProxmoxError extends Error {
	readonly kind: ProxmoxErrorKind;
	/** The request may have reached Proxmox before it failed */
	readonly sent: boolean;

	constructor(kind: ProxmoxErrorKind, detail: string, sent = false) {
		super(detail);
		this.name = 'ProxmoxError';
		this.kind = kind;
		this.sent = sent;
	}
}

export function toProblem(error: unknown): Problem {
	if (error instanceof ProxmoxError) {
		return { ...explanations[error.kind], detail: error.message };
	}
	console.error(error);
	return { ...explanations.other, detail: 'Interner Fehler, siehe Log der App.' };
}
