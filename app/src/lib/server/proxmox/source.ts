import type {
	Guest,
	GuestConfig,
	HistoryPoint,
	HistoryRange,
	Overview,
	Problem,
	Snapshot
} from '../../types.ts';

export type GuestRef = Pick<Guest, 'vmid' | 'type' | 'node'>;

/** Everything the app reads from Proxmox. Implemented by real.ts and demo.ts. */
export interface ProxmoxSource {
	overview(): Promise<Overview>;
	config(guest: GuestRef): Promise<GuestConfig>;
	snapshots(guest: GuestRef): Promise<Snapshot[]>;
	addresses(guest: GuestRef): Promise<string[]>;
	history(guest: GuestRef, range: HistoryRange): Promise<HistoryPoint[]>;
	/** VMIDs that are not part of any backup job */
	withoutBackupJob(): Promise<Set<number>>;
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
		title: 'Dem API-Token fehlen Leserechte',
		hint: 'Nötig sind VM.Audit, Sys.Audit und Datastore.Audit für Nutzer und Token.'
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

	constructor(kind: ProxmoxErrorKind, detail: string) {
		super(detail);
		this.name = 'ProxmoxError';
		this.kind = kind;
	}
}

export function toProblem(error: unknown): Problem {
	if (error instanceof ProxmoxError) {
		return { ...explanations[error.kind], detail: error.message };
	}
	console.error(error);
	return { ...explanations.other, detail: 'Interner Fehler, siehe Log der App.' };
}
