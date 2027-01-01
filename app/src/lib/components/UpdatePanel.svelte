<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Undo from '@lucide/svelte/icons/undo-2';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { t } from '#lib/i18n/index.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import { formatShortDate, formatSpan } from '#lib/format.ts';
	import { backupChoices, byHandOf, jobName, noUpdateReason, osResult, osText } from '#lib/updates.ts';
	import type { BackupChoice, Job, NoSnapshot, Problem, Service } from '#lib/types.ts';
	import Caution from './Caution.svelte';
	import JobSteps from './JobSteps.svelte';
	import JobLog from './JobLog.svelte';

	let {
		service,
		update,
		message,
		remembered,
		csrf
	}: {
		service: Service;
		update: {
			problem: Problem | null;
			jobs: Job[];
			choice: BackupChoice;
			bindMounts: string[];
			unsavedDisks: string[];
			noSnapshot: NoSnapshot | null;
			storage: string | null;
			checkUrl: string | null;
			rollback: { job: string; snapshot: string } | null;
			skipped: string | null;
			muted: boolean;
		};
		/** Why the last click was refused */
		message: string | null;
		/** The choice was just saved for this service */
		remembered: boolean;
		csrf: string;
	} = $props();
	const control = getControl();
	const text = t().updates;
	const { panel } = text;

	const latest = $derived(update.jobs[0] ?? null);
	const running = $derived(latest?.state === 'running');
	const older = $derived(update.jobs.slice(1));
	/** null: the user has not touched it, so the default applies */
	let picked = $state<BackupChoice | null>(null);
	const choice = $derived(picked ?? update.choice);
	let sending = $state(false);
	let dialog = $state<HTMLDialogElement>();

	const blocked = $derived<Record<BackupChoice, string | null>>({
		snapshot:
			update.noSnapshot === 'folder' ? panel.noSnapshot(update.bindMounts.join(', '))
			: update.noSnapshot === 'storage' ? text.noSnapshotStorage
			: null,
		backup: update.storage ? null : panel.noStorage,
		none: null
	});
	const notInBackup = $derived([...update.bindMounts, ...update.unsavedDisks]);
	/** The app has its own way to update. Then only the system is left. */
	const byHand = $derived(byHandOf(service.update));
	const cannotStart = $derived(service.status !== 'running' || Boolean(service.busy) || Boolean(control.pending[service.vmid]));

	const submit: FormSubmit = () => {
		sending = true;
		return async ({ update: apply }) => {
			await apply({ reset: false });
			sending = false;
		};
	};
	const submitUpdate: FormSubmit = (input) => {
		const after = submit(input);
		return async (result) => {
			// The choice was for this run only, or it is the default from now on.
			if (result.result.type === 'success') picked = null;
			await (await after)?.(result);
		};
	};
	const submitRollback: FormSubmit = (input) => {
		dialog?.close();
		return submit(input);
	};

	const looks = {
		running: { icon: Loader, css: 'animate-spin text-soft' },
		done: { icon: Check, css: 'text-good' },
		needs_input: { icon: Warn, css: 'text-warn' },
		failed: { icon: X, css: 'text-bad' },
		interrupted: { icon: Warn, css: 'text-warn' }
	};
	/** Done, but with something to look at, such as a package source that was left out */
	const lookOf = (job: Job) => (job.state === 'done' && job.problem ? looks.needs_input : looks[job.state]);
	function summary(job: Job): string {
		if (job.state === 'running') return `${t().services.jobs[job.type].busy} …`;
		if (job.problem) return job.problem.title;
		if (job.type === 'rollback') return panel.rolledBack;
		if (job.kind === 'os') return osResult(job);
		const change = job.changes[0];
		return change ? panel.changed(change.from, change.to) : text.run.sameVersion;
	}
	/** How this update can be undone. Said plainly, also when it cannot. */
	function wayBack(job: Job): string {
		if (job.type === 'rollback') return '';
		if (job.rolledBack) return panel.wasRolledBack;
		if (job.step === 'check' || job.step === 'backup') return '';
		if (job.snapshot) return update.rollback?.job === job.id ? panel.snapshot(job.snapshot) : panel.snapshotGone;
		if (job.backedUp) return panel.hasBackup;
		return panel.noWayBack;
	}
</script>

<section class="card scroll-mt-20 p-5 sm:p-6" id="update">
	<h2 class="section-title">{t().services.jobs.update.name}</h2>

	{#if service.update && !running}
		{const info = $derived(service.update)}
		<p class="mt-3 flex gap-2">
			{#if info.state === 'available'}
				<Update size={20} class="mt-0.5 shrink-0" aria-hidden="true" />
				<span><strong class="font-semibold">{panel.available(info.latest)}</strong> <span class="text-soft">{panel.installed(info.installed)}</span></span>
			{:else if info.state === 'current'}
				<Check size={20} class="mt-0.5 shrink-0 text-good" aria-hidden="true" />{panel.current(info.installed)}
			{:else if info.state === 'checking'}
				<Loader size={20} class="mt-0.5 shrink-0 animate-spin text-soft" aria-hidden="true" />{text.checkingVersion}
			{:else if byHand}
				{#if byHand === 'available'}<Update size={20} class="mt-0.5 shrink-0" aria-hidden="true" />{/if}
				{#if byHand === 'current'}<Check size={20} class="mt-0.5 shrink-0 text-good" aria-hidden="true" />{/if}
				{info.reason}
			{:else}
				<span>{panel.unknown} <span class="text-soft">{info.reason}</span></span>
			{/if}
		</p>
		{#if 'caution' in info && info.caution}<p class="mt-1"><Caution text={info.caution} /></p>{/if}
		{#if update.skipped}
			<p class="mt-2 text-soft">{panel.skipped(update.skipped)}</p>
		{/if}
	{:else if !running && noUpdateReason(service)}
		<p class="mt-3 text-soft">{noUpdateReason(service)}</p>
	{/if}

	{#if service.os && !running}
		{const os = $derived(service.os)}
		<p class="mt-3 flex gap-2">
			{#if os.state === 'available'}
				<Update size={20} class="mt-0.5 shrink-0" aria-hidden="true" />
				<span><strong class="font-semibold">{panel.systemAvailable}</strong> <span class="text-soft wrap-anywhere">{osText(os)}{os.other.length > 0 ? `. ${text.otherSources(os.other.join(', '))}` : ''}</span></span>
			{:else if os.state === 'current'}
				<Check size={20} class="mt-0.5 shrink-0 text-good" aria-hidden="true" />{panel.systemCurrent(os.name)}
			{:else if os.state === 'checking'}
				<Loader size={20} class="mt-0.5 shrink-0 animate-spin text-soft" aria-hidden="true" />{panel.systemChecking}
			{:else}
				<span>{panel.systemUnknown} <span class="text-soft">{os.reason}</span></span>
			{/if}
		</p>
	{/if}

	{#if latest}
		{const look = $derived(lookOf(latest))}
		{const back = $derived(latest.state === 'running' ? '' : wayBack(latest))}
		<div class="mt-4 rounded-2xl border border-line p-4" aria-label={text.run.last} role="group">
			<div class="flex items-start gap-3">
				<look.icon size={22} class="mt-0.5 shrink-0 {look.css}" aria-hidden="true" />
				<div class="min-w-0 flex-1" aria-live="polite">
					<p class="font-semibold wrap-anywhere">{summary(latest)}</p>
					{#if latest.problem}<p class="mt-0.5 text-soft">{latest.problem.hint}</p>{/if}
					{#if latest.rebootRequired && latest.state === 'done'}
						<p class="mt-0.5">{text.run.wantsRestart}</p>
					{/if}
					{#if latest.state === 'done' && latest.verified === null}
						<p class="mt-0.5 text-soft">{panel.unverified}</p>
					{/if}
					{#if back}<p class="mt-0.5 text-soft wrap-anywhere">{back}</p>{/if}
					<p class="mt-0.5 text-sm text-soft">
						{jobName(latest)} · {formatShortDate(latest.startedAt)}{latest.endedAt ? ` · ${formatSpan(latest.endedAt - latest.startedAt)}` : ''}
					</p>
				</div>
			</div>

			{#if latest.state !== 'done'}
				<div class="mt-4"><JobSteps job={latest} /></div>
			{/if}

			{#if update.rollback || (latest.problem && !running)}
				<div class="mt-4 flex flex-wrap gap-2">
					{#if update.rollback && !running}
						<button class="btn" disabled={sending} onclick={() => dialog?.showModal()}><Undo size={18} aria-hidden="true" />{panel.rollBack} …</button>
					{/if}
					{#if latest.problem && !running && update.muted}
						<p class="flex min-h-11 items-center text-sm text-soft" role="status">{panel.muted}</p>
					{:else if latest.problem && !running}
						<form method="POST" action="?/seen" {@attach fromAction(enhance, () => submit)}>
							<input type="hidden" name="csrf" value={csrf} />
							<input type="hidden" name="job" value={latest.id} />
							<button class="btn bg-transparent text-soft" disabled={sending}>{panel.mute}</button>
						</form>
					{/if}
				</div>
			{/if}

			{#if latest.problem}
				<details class="mt-3 text-sm text-soft">
					<summary class="fold py-1">{t().general.original}</summary>
					<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{latest.problem.detail}</p>
				</details>
			{/if}
			{#if running}
				<div class="mt-4">{#key latest.id}<JobLog vmid={service.vmid} job={latest.id} />{/key}</div>
				<p class="mt-2 text-sm text-soft">{panel.keepsRunning}</p>
			{:else}
				{@render log(latest)}
			{/if}
		</div>
	{/if}

	{#if update.problem}
		<div class="mt-4 rounded-2xl bg-sunken p-4">
			<p class="font-medium">{update.problem.title}</p>
			<p class="mt-0.5 text-soft">{update.problem.hint}</p>
		</div>
	{:else if !running && (service.os || !byHand)}
		<form method="POST" action="?/update" class="mt-5" {@attach fromAction(enhance, () => submitUpdate)}>
			<input type="hidden" name="csrf" value={csrf} />
			<fieldset>
				<legend class="mb-2 text-soft">{panel.backupFirst}</legend>
				<div class="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1">
					{#each backupChoices as entry (entry)}
						<label class="grid min-h-11 place-items-center rounded-lg text-[0.9375rem] font-medium has-checked:bg-card has-disabled:text-soft has-disabled:line-through has-focus-visible:outline-2">
							<input class="sr-only" type="radio" name="backup" value={entry} checked={choice === entry} disabled={blocked[entry] !== null} onchange={() => (picked = entry)} />
							{text.backups[entry].label}
						</label>
					{/each}
				</div>
			</fieldset>
			<p class="mt-2 text-sm text-soft">{blocked[choice] === null ? text.backups[choice].hint : ''}{choice === 'backup' && update.storage ? ` ${panel.goesTo(update.storage)}` : ''}</p>
			{#if choice === 'backup' && notInBackup.length > 0}
				<p class="mt-1 text-sm">{panel.notInBackup} <span class="font-mono wrap-anywhere">{notInBackup.join(', ')}</span></p>
			{/if}
			{#each backupChoices as entry (entry)}
				{#if blocked[entry]}<p class="mt-1 text-sm text-soft wrap-anywhere">{blocked[entry]}</p>{/if}
			{/each}
			{#if choice !== update.choice}
				<button class="btn mt-3" formaction="?/remember" disabled={sending}>{panel.remember}</button>
			{:else if remembered}
				<p class="mt-2 text-sm text-soft" role="status">{panel.remembered(text.backups[update.choice].label)}</p>
			{/if}
			<div class="mt-4 flex flex-wrap items-center gap-3">
				{#if service.update && !byHand}
					<button name="kind" value="app" class="btn {service.update.state === 'available' ? 'btn-main' : ''}" disabled={sending || cannotStart || blocked[choice] !== null}>
						<Update size={18} aria-hidden="true" />{sending ? text.starting : text.start}
					</button>
				{/if}
				{#if service.os}
					<button name="kind" value="os" class="btn {service.os.state === 'available' && service.update?.state !== 'available' ? 'btn-main' : ''}" disabled={sending || cannotStart || blocked[choice] !== null}>
						{panel.startSystem}
					</button>
				{/if}
				{#if service.status !== 'running'}<span class="text-sm text-soft">{text.onlyRunning}</span>{/if}
			</div>
		</form>
	{/if}
	{#if message}<p class="mt-3 text-bad" role="alert">{message}</p>{/if}

	{#if older.length > 0}
		<details class="group mt-5 border-t border-line pt-3">
			<summary class="flex min-h-11 items-center justify-between font-medium">
				{panel.earlier}
				<ChevronDown size={20} class="text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<ul class="divide-y divide-line">
				{#each older as job (job.id)}
					{const look = $derived(lookOf(job))}
					<li class="py-3">
						<div class="flex items-start gap-3">
							<look.icon size={20} class="mt-0.5 shrink-0 {look.css}" aria-hidden="true" />
							<div class="min-w-0 flex-1">
								<p class="font-medium wrap-anywhere">{summary(job)}</p>
								<p class="text-sm text-soft">{jobName(job)} · {formatShortDate(job.startedAt)}{job.rolledBack ? ` · ${panel.rolledBackMark}` : ''}</p>
								{@render log(job)}
							</div>
						</div>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

{#snippet log(job: Job)}
	{let open = $state(false)}
	<details class="mt-2 text-sm" bind:open>
		<summary class="fold py-1 text-soft">{panel.log}</summary>
		{#if open}<div class="mt-1"><JobLog vmid={service.vmid} job={job.id} /></div>{/if}
	</details>
{/snippet}

<dialog bind:this={dialog} class="floating m-auto w-[calc(100%-2rem)] max-w-md p-6" aria-labelledby="rollback-title" aria-describedby="rollback-text">
	<h2 id="rollback-title" class="text-xl font-semibold wrap-anywhere">{panel.confirm.title(service.title)}</h2>
	<p id="rollback-text" class="mt-2 text-soft">
		{panel.confirm.text}
	</p>
	{#if update.rollback}<p class="mt-2 font-mono text-sm text-soft wrap-anywhere">{update.rollback.snapshot}</p>{/if}
	<form method="POST" action="?/rollback" class="mt-6 grid grid-cols-2 gap-3" {@attach fromAction(enhance, () => submitRollback)}>
		<input type="hidden" name="csrf" value={csrf} />
		<input type="hidden" name="confirmed" value="1" />
		<input type="hidden" name="job" value={update.rollback?.job ?? ''} />
		<!-- svelte-ignore a11y_autofocus -->
		<button type="button" class="btn" autofocus onclick={() => dialog?.close()}>{t().general.cancel}</button>
		<button class="btn btn-bad">{panel.rollBack}</button>
	</form>
</dialog>
