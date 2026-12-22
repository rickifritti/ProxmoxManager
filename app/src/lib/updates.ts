import type { BackupChoice, JobStep, JobType } from './types.ts';

export const backupText: Record<BackupChoice, { label: string; hint: string }> = {
	snapshot: { label: 'Snapshot', hint: 'Dauert Sekunden. Danach geht Zurückrollen mit einem Klick.' },
	backup: { label: 'Backup', hint: 'Dauert länger. Wiederherstellen geht nur in Proxmox.' },
	none: { label: 'Nichts', hint: 'Geht das Update schief, gibt es keinen Weg zurück.' }
};

export const isBackupChoice = (value: unknown): value is BackupChoice =>
	typeof value === 'string' && Object.hasOwn(backupText, value);

export const jobText: Record<JobType, { busy: string; name: string }> = {
	update: { busy: 'Wird aktualisiert', name: 'Update' },
	rollback: { busy: 'Wird zurückgerollt', name: 'Zurückrollen' }
};

export const stepText: Record<JobStep, string> = {
	check: 'Prüfen',
	backup: 'Sichern',
	update: 'Update',
	rollback: 'Zurückrollen',
	verify: 'Funktionscheck'
};

export const jobSteps: Record<JobType, JobStep[]> = {
	update: ['check', 'backup', 'update', 'verify'],
	rollback: ['check', 'rollback', 'verify']
};

const TAGS = ['community-script', 'proxmox-helper-scripts'];
/** Only containers from the community scripts bring the command that updates them. */
export const isUpdatable = (guest: { type: string; tags: string[] }) =>
	guest.type === 'lxc' && guest.tags.some((tag) => TAGS.includes(tag));
