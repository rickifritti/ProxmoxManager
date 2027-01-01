import type { Language } from './i18n/index.ts';

/** What a message can be about. The user picks. */
export const notifyKinds = ['down', 'backup', 'storage', 'update', 'exploited', 'newUpdates', 'newVersion', 'scheduleOk'] as const;
export type NotifyKind = (typeof notifyKinds)[number];
export const isNotifyKind = (value: unknown): value is NotifyKind => notifyKinds.includes(value as NotifyKind);

export const defaultKinds: NotifyKind[] = ['down', 'backup', 'storage', 'update'];

/**
 * For this one the app looks up the waiting packages on the internet by itself. So it can only be
 * switched on where the expert view is on, which says what is sent. Switching it off always works.
 */
export const needsExpert = (kind: NotifyKind) => kind === 'exploited';

export const DEFAULT_SERVER = 'https://ntfy.sh';

export interface NotifySettings {
	enabled: boolean;
	/** Whoever knows it can read the messages, so it is random. */
	topic: string;
	server: string;
	/** Nothing is sent before a test message has left. Until then nobody may be listening. */
	tested: boolean;
	kinds: NotifyKind[];
	/** Of the messages. All phones with the topic get the same ones, no matter how the app looks on which device. */
	language: Language;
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
	/** Why only ntfy or only the app got it */
	partly?: string | null;
}
