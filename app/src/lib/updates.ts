import type { BackupChoice, BulkItem, BulkItemState, BulkRun, HelperJob, JobStep, JobType, OsInfo, UpdateKind, ScheduleBackup } from './types.ts';

export const backupText: Record<BackupChoice, { label: string; hint: string }> = {
	snapshot: { label: 'Snapshot', hint: 'Dauert Sekunden. Danach geht Zurückrollen mit einem Klick.' },
	backup: { label: 'Backup', hint: 'Dauert länger. Wiederherstellen geht nur in Proxmox.' },
	none: { label: 'Nichts', hint: 'Geht das Update schief, gibt es keinen Weg zurück.' }
};
export const scheduleBackupText: Record<ScheduleBackup, { label: string; hint: string; summary: string }> = {
	service: { label: 'Wie beim Dienst', hint: 'Es gilt, was beim jeweiligen Dienst eingestellt ist. Steht dort „Nichts“, läuft das Update ohne Sicherung.', summary: 'Sicherung wie beim Dienst' },
	snapshot: { label: 'Snapshot', hint: 'Container, die einen Ordner vom Host nutzen, bekommen stattdessen ein Backup.', summary: 'Mit Snapshot' },
	backup: { label: 'Backup', hint: 'Dauert länger. Wiederherstellen geht nur in Proxmox.', summary: 'Mit Backup' },
	none: { label: 'Nichts', hint: backupText.none.hint, summary: 'Ohne Sicherung' }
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
	restart: 'Neustart',
	rollback: 'Zurückrollen',
	verify: 'Funktionscheck',
	cleanup: 'Löschen'
};

export const jobSteps: Record<JobType, JobStep[]> = {
	update: ['check', 'backup', 'update', 'verify'],
	rollback: ['check', 'rollback', 'verify'],
	cleanup: ['check', 'cleanup']
};

type Kinded = Pick<HelperJob, 'type' | 'kind'>;
export const stepsOf = ({ type, kind, step }: Kinded & Pick<HelperJob, 'step'>): JobStep[] =>
	type === 'update' && step === 'rollback' ? [...jobSteps.update, 'rollback'] : type === 'update' && kind === 'os' ? ['check', 'backup', 'update', 'restart', 'verify'] : jobSteps[type];
export type StepJob = Pick<HelperJob, 'type' | 'kind' | 'step' | 'state' | 'error'>;
export function stepState(job: StepJob, step: JobStep): 'done' | 'now' | 'failed' | 'open' {
	const steps = stepsOf(job);
	const [index, current] = [steps.indexOf(step), steps.indexOf(job.step)];
	// An update only gets to this step because the check has failed.
	if (job.type === 'update' && job.step === 'rollback') {
		if (step === 'verify') return 'failed';
		if (index === current && job.error === 'rolled_back') return 'done';
	}
	if (index !== current) return index < current ? 'done' : 'open';
	return job.state === 'running' ? 'now' : job.state === 'done' ? 'done' : 'failed';
}
/** How much of a run is done, from 0 to 1. The steps of the current container count too. */
export function runShare({ items, kind }: Pick<BulkRun, 'items' | 'kind'>): number {
	const done = items.reduce((sum, { state, step }) => {
		if (state === 'waiting') return sum;
		if (state !== 'running') return sum + 1;
		const steps = stepsOf({ type: 'update', kind, step: step ?? 'check' });
		return sum + Math.max(steps.indexOf(step ?? 'check'), 0) / steps.length;
	}, 0);
	return items.length === 0 ? 1 : done / items.length;
}
export const jobName = ({ type, kind }: Kinded): string => (type === 'update' && kind === 'os' ? 'OS-Update' : jobText[type].name);

export const isUpdateKind = (value: unknown): value is UpdateKind => value === 'app' || value === 'os';
export const kindText: Record<UpdateKind, string> = { app: 'Apps', os: 'OS' };

const packagesText = (count: number) => (count === 1 ? '1 Paket' : `${count} Pakete`);
/** For example "Debian 13 · 14 Pakete, davon 3 Sicherheitsupdates" */
export function osText(info: Pick<Extract<OsInfo, { state: 'available' }>, 'name' | 'packages' | 'security'>): string {
	const security = info.security === 0 ? '' : info.security === 1 ? ', davon 1 Sicherheitsupdate' : `, davon ${info.security} Sicherheitsupdates`;
	return `${info.name} · ${packagesText(info.packages)}${security}`;
}
/** What an update of the system has changed */
export function osResult({ packages = 0, restarted = false }: { packages?: number; restarted?: boolean }): string {
	if (packages === 0) return 'Fertig, es gab nichts zu aktualisieren';
	return `${packagesText(packages)} aktualisiert${restarted ? ', Container neu gestartet' : ''}`;
}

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

/** Why the app cannot update the system of this service. null if it can. */
export function noOsReason(guest: { type: string; isOwn: boolean; os: OsInfo | null }): string | null {
	if (guest.isOwn) return 'Hier läuft ProxmoxManager selbst. Gib in der Konsole dieses Containers „apt update && apt upgrade“ ein.';
	if (guest.type !== 'lxc') return 'Das geht nur in Containern, nicht in VMs. Aktualisiere das System direkt in der VM.';
	return guest.os ? null : 'Das geht bisher nur mit Debian und Ubuntu.';
}

/** For example "4 Updates, 2 mit Snapshot, 1 mit Backup, 1 ohne Sicherung" */
export function planText(choices: BackupChoice[], kind: UpdateKind = 'app'): string {
	const word = kind === 'os' ? 'OS-Update' : 'Update';
	const count = (choice: BackupChoice) => choices.filter((entry) => entry === choice).length;
	const parts = [
		[count('snapshot'), 'mit Snapshot'],
		[count('backup'), 'mit Backup'],
		[count('none'), 'ohne Sicherung']
	] as const;
	return [
		choices.length === 1 ? `1 ${word}` : `${choices.length} ${word}s`,
		...parts.filter(([n]) => n > 0).map(([n, text]) => `${n} ${text}`)
	].join(', ');
}

/** For example "8 aktualisiert, 1 übersprungen, 1 fehlgeschlagen" */
export function resultText(items: Pick<BulkItem, 'state'>[]): string {
	const names: [BulkItemState, string][] = [
		['done', 'aktualisiert'],
		['skipped', 'übersprungen'],
		['needs_input', 'bitte selbst machen'],
		['rolled_back', 'zurückgerollt'],
		['failed', 'fehlgeschlagen'],
		['interrupted', 'unterbrochen']
	];
	return names
		.map(([state, name]) => [items.filter((item) => item.state === state).length, name] as const)
		.filter(([n]) => n > 0)
		.map(([n, name]) => `${n} ${name}`)
		.join(', ');
}
