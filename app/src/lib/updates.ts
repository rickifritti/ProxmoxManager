import type { BackupChoice, BulkItem, BulkItemState, JobStep, JobType } from './types.ts';

export const backupText: Record<BackupChoice, { label: string; hint: string }> = {
	snapshot: { label: 'Snapshot', hint: 'Dauert Sekunden. Danach geht Zurückrollen mit einem Klick.' },
	backup: { label: 'Backup', hint: 'Dauert länger. Wiederherstellen geht nur in Proxmox.' },
	none: { label: 'Nichts', hint: 'Geht das Update schief, gibt es keinen Weg zurück.' }
};

export const isBackupChoice = (value: unknown): value is BackupChoice =>
	typeof value === 'string' && Object.hasOwn(backupText, value);

export const jobText: Record<JobType, { busy: string; name: string }> = {
	update: { busy: 'Wird aktualisiert', name: 'Update' },
	rollback: { busy: 'Wird zurückgerollt', name: 'Zurückrollen' },
	cleanup: { busy: 'Alter Snapshot wird gelöscht', name: 'Aufräumen' }
};

export const stepText: Record<JobStep, string> = {
	check: 'Prüfen',
	backup: 'Sichern',
	update: 'Update',
	rollback: 'Zurückrollen',
	verify: 'Funktionscheck',
	cleanup: 'Löschen'
};

export const jobSteps: Record<JobType, JobStep[]> = {
	update: ['check', 'backup', 'update', 'verify'],
	rollback: ['check', 'rollback', 'verify'],
	cleanup: ['check', 'cleanup']
};

const TAGS = ['community-script', 'proxmox-helper-scripts'];
/** Only containers from the community scripts bring the command that updates them. */
export const isUpdatable = (guest: { type: string; tags: string[] }) =>
	guest.type === 'lxc' && guest.tags.some((tag) => TAGS.includes(tag));

/** Why the update command does not work for this service. null if it does. */
export function noUpdateReason(guest: { type: string; tags: string[]; isOwn: boolean }): string | null {
	if (guest.isOwn) return 'Hier läuft ProxmoxManager selbst. Neue Versionen holst du mit „update“ in der Konsole dieses Containers.';
	if (guest.type !== 'lxc') return 'Der Update-Befehl geht nur in Containern, nicht in VMs. Aktualisiere sie direkt in der VM.';
	return isUpdatable(guest) ? null : 'Der Update-Befehl geht hier nicht, weil dem Container das Tag „community-script“ fehlt.';
}

/** For example "4 Updates, 2 mit Snapshot, 1 mit Backup, 1 ohne Sicherung" */
export function planText(choices: BackupChoice[]): string {
	const count = (choice: BackupChoice) => choices.filter((entry) => entry === choice).length;
	const parts = [
		[count('snapshot'), 'mit Snapshot'],
		[count('backup'), 'mit Backup'],
		[count('none'), 'ohne Sicherung']
	] as const;
	return [
		choices.length === 1 ? '1 Update' : `${choices.length} Updates`,
		...parts.filter(([n]) => n > 0).map(([n, text]) => `${n} ${text}`)
	].join(', ');
}

/** For example "8 aktualisiert, 1 übersprungen, 1 fehlgeschlagen" */
export function resultText(items: Pick<BulkItem, 'state'>[]): string {
	const names: [BulkItemState, string][] = [
		['done', 'aktualisiert'],
		['skipped', 'übersprungen'],
		['needs_input', 'bitte selbst machen'],
		['failed', 'fehlgeschlagen'],
		['interrupted', 'unterbrochen']
	];
	return names
		.map(([state, name]) => [items.filter((item) => item.state === state).length, name] as const)
		.filter(([n]) => n > 0)
		.map(([n, name]) => `${n} ${name}`)
		.join(', ');
}
