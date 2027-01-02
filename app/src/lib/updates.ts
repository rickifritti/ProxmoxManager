import { t, type Texts } from './i18n/index.ts';
import type { BackupChoice, BulkItem, BulkItemState, BulkRun, HelperJob, JobStep, JobType, OsInfo, UpdateInfo, UpdateKind } from './types.ts';

export const backupChoices: BackupChoice[] = ['snapshot', 'backup', 'none'];
export const isBackupChoice = (value: unknown): value is BackupChoice =>
	(backupChoices as unknown[]).includes(value);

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
export const jobName = ({ type, kind }: Kinded): string => (type === 'update' && kind === 'os' ? t().services.osUpdate : t().services.jobs[type].name);

export const isUpdateKind = (value: unknown): value is UpdateKind => value === 'app' || value === 'os';

/** For example "Debian 13 · 14 Pakete, davon 3 Sicherheitsupdates" */
export const osText = ({ name, packages, security }: Pick<Extract<OsInfo, { state: 'available' }>, 'name' | 'packages' | 'security'>): string =>
	t().updates.system(name, packages, security);
/** What an update of the system has changed */
export const osResult = ({ packages = 0, restarted = false }: { packages?: number; restarted?: boolean }): string => t().updates.systemDone(packages, restarted);

const TAGS = ['community-script', 'proxmox-helper-scripts'];
/** Only containers from the community scripts bring the command that updates them. */
export const isUpdatable = (guest: { type: string; tags: string[] }) =>
	guest.type === 'lxc' && guest.tags.some((tag) => TAGS.includes(tag));

/** Set if the update command does nothing for this app, for example because it is updated on its own web page */
export const byHandOf = (info: UpdateInfo | OsInfo | null) => (info?.state === 'unknown' && 'byHand' in info ? info.byHand : undefined);

type Impossible = keyof Texts['updates']['impossible'];
/** Why the update command does not work for this service. null if it does. */
export function noUpdate(guest: { type: string; tags: string[]; isOwn: boolean }): 'own' | 'vm' | 'noTag' | null {
	if (guest.isOwn) return 'own';
	if (guest.type !== 'lxc') return 'vm';
	return isUpdatable(guest) ? null : 'noTag';
}
/** Why the app cannot update the system of this service. null if it can. */
function noOs(guest: { type: string; isOwn: boolean; os: OsInfo | null }): Impossible | null {
	if (guest.isOwn) return 'ownSystem';
	if (guest.type !== 'lxc') return 'vmSystem';
	return guest.os ? null : 'otherSystem';
}
const reasonOf = (why: Impossible | null): string | null => (why ? t().updates.impossible[why] : null);
export const noUpdateReason = (guest: Parameters<typeof noUpdate>[0]): string | null => reasonOf(noUpdate(guest));
export const noOsReason = (guest: Parameters<typeof noOs>[0]): string | null => reasonOf(noOs(guest));

/** For example "4 Updates, 2 mit Snapshot, 1 mit Backup, 1 ohne Sicherung" */
export function planText(choices: BackupChoice[], kind: UpdateKind = 'app'): string {
	const { plan } = t().updates;
	const count = (choice: BackupChoice) => choices.filter((entry) => entry === choice).length;
	return [plan[kind](choices.length), ...backupChoices.filter((choice) => count(choice) > 0).map((choice) => plan[choice](count(choice)))].join(', ');
}

/** For example "8 aktualisiert, 1 übersprungen, 1 fehlgeschlagen". The texts come last, so that it can be remembered too. */
export const resultOf = (items: Pick<BulkItem, 'state'>[]) => ({ services: { results, together } }: Texts): string => {
	const count = (state: BulkItemState) => items.filter((item) => item.state === state).length;
	const states = ['done', 'skipped', 'needs_input', 'rolled_back', 'failed', 'interrupted'] as const;
	return together(...states.filter((state) => count(state) > 0).map((state) => results[state](count(state))));
};
export const resultText = (items: Pick<BulkItem, 'state'>[]): string => resultOf(items)(t());
