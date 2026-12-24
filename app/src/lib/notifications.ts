/** What a message can be about. The user picks. */
export const notifyKinds = ['down', 'backup', 'storage', 'update', 'newUpdates', 'newVersion', 'scheduleOk'] as const;
export type NotifyKind = (typeof notifyKinds)[number];
export const isNotifyKind = (value: unknown): value is NotifyKind => notifyKinds.includes(value as NotifyKind);

export const notifyText: Record<NotifyKind, { label: string; hint: string }> = {
	down: { label: 'Ausfälle', hint: 'Ein Dienst, ein Host oder Proxmox ist seit 3 Minuten nicht da' },
	backup: { label: 'Backups', hint: 'Fehlgeschlagen oder zu alt' },
	storage: { label: 'Speicher', hint: 'Ein Speicher oder die Platte eines Dienstes wird voll' },
	update: { label: 'Probleme bei Updates', hint: 'Ein Update ist fehlgeschlagen oder ein Zeitplan nicht gestartet' },
	newUpdates: { label: 'Neue Updates', hint: 'Für eine App oder das OS gibt es ein Update' },
	newVersion: { label: 'Neue Version von ProxmoxManager', hint: 'Einmal pro Version' },
	scheduleOk: { label: 'Zeitplan fertig', hint: 'Geplante Updates haben alle geklappt' }
};
export const defaultKinds: NotifyKind[] = ['down', 'backup', 'storage', 'update'];

export const DEFAULT_SERVER = 'https://ntfy.sh';

export interface NotifySettings {
	enabled: boolean;
	/** Whoever knows it can read the messages, so it is random. */
	topic: string;
	server: string;
	/** Nothing is sent before a test message has left. Until then nobody may be listening. */
	tested: boolean;
	kinds: NotifyKind[];
	/** Also report when a problem is over */
	recovered: boolean;
	/** Leaves out names and details */
	neutral: boolean;
	/** Address of the app for a tap on the message. It is sent along, so null unless the user wants it. */
	link: string | null;
	/** "22:00" to "07:00", on the clock of `zone` */
	quiet: { from: string; to: string } | null;
	zone: string;
}

export interface NotifyLogEntry {
	/** Unix time in seconds */
	at: number;
	title: string;
	text: string;
	/** Why it could not be sent. null if it was. */
	error: string | null;
}
