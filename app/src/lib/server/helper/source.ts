import type { BackupChoice, HelperJob, UpdateKind } from '../../types.ts';

/** What a container tells about its update command. All of it is untrusted text. */
export interface HelperContainer {
	vmid: number;
	error: string | null;
	script: string;
	/** The command points to a server that no longer exists */
	retired: boolean;
	versions: Record<string, string>;
	/** For example "debian" or "alpine". null: the helper is too old to know it. */
	os: string | null;
	/** Versions of packages that are apps. null: the helper is too old to know them. */
	packages: Record<string, string> | null;
}

/** One waiting package. All of it is untrusted text. */
export interface HelperPackage {
	name: string;
	/** null: the package is new */
	from: string | null;
	to: string;
	security: boolean;
	/** Does not come from Debian or Ubuntu */
	foreign: boolean;
	/** What it was built from. null: not known. */
	source: string | null;
	sourceFrom: string | null;
	sourceTo: string | null;
}

/** What a container tells about the packages of its system. All of it is untrusted text. */
export interface HelperSystem {
	vmid: number;
	/** false: a system without apt, such as Alpine */
	supported: boolean;
	name: string;
	packages: number;
	security: number;
	other: string[];
	/** null: the helper is too old to list them */
	list: HelperPackage[] | null;
	error: string | null;
	/** Unix time in seconds. null: not looked at yet. */
	checkedAt: number | null;
}

/** What a Proxmox host tells about its own packages */
export interface HelperHostSystem extends Omit<HelperSystem, 'vmid'> {
	/** A package source did not answer, so packages may be missing */
	incomplete: boolean;
	/** That was the source of Proxmox that needs a subscription */
	enterprise: boolean;
	/** A newer kernel is installed than the one that is running */
	restart: boolean;
}

/** Which backups exist as files on the storages of a host */
export interface HelperBackupFiles {
	/** false: there may be more, so a missing file proves nothing */
	complete: boolean;
	/** `at` is the start of the backup, as Unix time in seconds */
	files: { vmid: number; at: number }[];
}

export type HelperOrder =
	| { type: 'update'; kind?: Extract<UpdateKind, 'os'>; vmid: number; backup: BackupChoice; storage?: string; poolLimit: number; checkUrl?: string; autoRollback?: true; ref?: string }
	| { type: 'rollback'; vmid: number; job: string; checkUrl?: string }
	/** Deletes the snapshot of one update */
	| { type: 'cleanup'; vmid: number; job: string };

export interface LogChunk {
	/** Whole lines only */
	text: string;
	next: number;
	running: boolean;
}

/** The update helper on each Proxmox host. Implemented by real.ts and demo.ts. */
export interface HelperSource {
	has(node: string): boolean;
	/** Address of the helper, without the port. null if there is none. */
	address(node: string): string | null;
	/** Whether another host has the same token */
	sharesToken(node: string): boolean;
	/** Checksum of the running helper. null: it is too old to know. Empty: it could not find out. */
	build(node: string): Promise<string | null>;
	containers(node: string): Promise<HelperContainer[]>;
	/** Answers at once with what is known, or with `wait` after looking into all containers. */
	systems(node: string, wait: boolean): Promise<HelperSystem[]>;
	/** The packages of the host itself. The helper can only look, never install them. */
	hostSystem(node: string): Promise<HelperHostSystem>;
	backupFiles(node: string): Promise<HelperBackupFiles>;
	/** The last lines a running container has logged itself. Untrusted text. */
	containerLog(node: string, vmid: number): Promise<string>;
	jobs(node: string): Promise<HelperJob[]>;
	log(node: string, id: string, from: number): Promise<LogChunk>;
	/** Orders with a `ref` that has already arrived return the job from then. */
	start(node: string, order: HelperOrder): Promise<HelperJob>;
}

export type HelperErrorKind = 'missing' | 'unreachable' | 'certificate' | 'auth' | 'refused' | 'other';

export class HelperError extends Error {
	readonly kind: HelperErrorKind;
	/** Fixed code of a refused order, for example "busy" */
	readonly code: string | null;
	/** The order may have arrived before it failed */
	readonly sent: boolean;

	constructor(kind: HelperErrorKind, detail: string, code: string | null = null, sent = false) {
		super(detail);
		this.name = 'HelperError';
		this.kind = kind;
		this.code = code;
		this.sent = sent;
	}
}
