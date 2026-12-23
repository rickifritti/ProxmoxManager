<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Dot from '@lucide/svelte/icons/circle';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Undo from '@lucide/svelte/icons/undo-2';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { getControl } from '#lib/control.svelte.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import { formatShortDate, formatSpan } from '#lib/format.ts';
	import { backupText, jobName, jobText, noUpdateReason, osResult, osText, stepsOf, stepText } from '#lib/updates.ts';
	import type { BackupChoice, Job, Problem, Service } from '#lib/types.ts';
	import JobLog from './JobLog.svelte';

	let {
		service,
		update,
		message,
		csrf
	}: {
		service: Service;
		update: {
			problem: Problem | null;
			jobs: Job[];
			choice: BackupChoice;
			bindMounts: string[];
			storage: string | null;
			checkUrl: string | null;
			rollback: { job: string; snapshot: string } | null;
			skipped: string | null;
		};
		/** Why the last click was refused */
		message: string | null;
		csrf: string;
	} = $props();
	const control = getControl();

	const latest = $derived(update.jobs[0] ?? null);
	const running = $derived(latest?.state === 'running');
	const older = $derived(update.jobs.slice(1));
	/** null: the user has not touched it, so the default applies */
	let picked = $state<BackupChoice | null>(null);
	const choice = $derived(picked ?? update.choice);
	let sending = $state(false);
	let dialog = $state<HTMLDialogElement>();

	const choices: BackupChoice[] = ['snapshot', 'backup', 'none'];
	const blocked = $derived<Record<BackupChoice, string | null>>({
		snapshot:
			update.bindMounts.length > 0
				? `Ein Snapshot geht hier nicht, weil der Container einen Ordner vom Host nutzt: ${update.bindMounts.join(', ')}`
				: null,
		backup: update.storage ? null : '„Backup“ geht nicht: In Proxmox gibt es auf diesem Host keinen Speicher dafür.',
		none: null
	});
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
			// The choice was for this run only.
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
	function summary(job: Job): string {
		if (job.state === 'running') return `${jobText[job.type].busy} …`;
		if (job.problem) return job.problem.title;
		if (job.type === 'rollback') return 'Zurückgerollt';
		if (job.kind === 'os') return osResult(job);
		const change = job.changes[0];
		return change ? `Aktualisiert von ${change.from} auf ${change.to}` : 'Fertig, die Version hat sich nicht geändert';
	}
	function stepState(job: Job, index: number): 'done' | 'now' | 'failed' | 'open' {
		const steps = stepsOf(job);
		const current = steps.indexOf(job.step);
		// It got this far because the check has failed.
		if (job.type === 'update' && job.step === 'rollback') {
			if (steps[index] === 'verify') return 'failed';
			if (index === current && job.error === 'rolled_back') return 'done';
		}
		if (index !== current) return index < current ? 'done' : 'open';
		return job.state === 'running' ? 'now' : job.state === 'done' ? 'done' : 'failed';
	}
	/** How this update can be undone. Said plainly, also when it cannot. */
	function wayBack(job: Job): string {
		if (job.type === 'rollback') return '';
		if (job.rolledBack) return 'Dieses Update wurde zurückgerollt.';
		if (job.step === 'check' || job.step === 'backup') return '';
		if (job.snapshot) return update.rollback?.job === job.id ? `Snapshot: ${job.snapshot}` : 'Den Snapshot dazu gibt es nicht mehr.';
		if (job.backedUp) return 'Es gibt ein Backup. Wiederherstellen geht nur in Proxmox.';
		return 'Ohne Sicherung aktualisiert. Zurückrollen geht deshalb nicht.';
	}
</script>

<section class="card mt-4 scroll-mt-20 p-5 sm:p-6" id="update">
	<h2 class="section-title">Update</h2>

	{#if service.update && !running}
		{const info = $derived(service.update)}
		<p class="mt-3 flex gap-2">
			{#if info.state === 'available'}
				<Update size={20} class="mt-0.5 shrink-0" aria-hidden="true" />
				<span><strong class="font-semibold">Version {info.latest} ist da.</strong> <span class="text-soft">Installiert ist {info.installed}.</span></span>
			{:else if info.state === 'current'}
				<Check size={20} class="mt-0.5 shrink-0 text-good" aria-hidden="true" />Aktuell, Version {info.installed}
			{:else if info.state === 'checking'}
				<Loader size={20} class="mt-0.5 shrink-0 animate-spin text-soft" aria-hidden="true" />Die Version wird geprüft …
			{:else}
				<span>Ob es ein Update gibt, ist unbekannt. <span class="text-soft">{info.reason}</span></span>
			{/if}
		</p>
		{#if update.skipped}
			<p class="mt-2 text-soft">Zeitpläne überspringen Version {update.skipped}, weil der Dienst danach nicht mehr lief. Die nächste Version probieren sie wieder. Von Hand kannst du jederzeit aktualisieren.</p>
		{/if}
	{:else if !running && noUpdateReason(service)}
		<p class="mt-3 text-soft">{noUpdateReason(service)}</p>
	{/if}

	{#if service.os && !running}
		{const os = $derived(service.os)}
		<p class="mt-3 flex gap-2">
			{#if os.state === 'available'}
				<Update size={20} class="mt-0.5 shrink-0" aria-hidden="true" />
				<span><strong class="font-semibold">OS-Updates sind da.</strong> <span class="text-soft wrap-anywhere">{osText(os)}{os.other.length > 0 ? `. Dabei sind auch Pakete aus anderen Quellen: ${os.other.join(', ')}` : ''}</span></span>
			{:else if os.state === 'current'}
				<Check size={20} class="mt-0.5 shrink-0 text-good" aria-hidden="true" />OS aktuell, {os.name}
			{:else if os.state === 'checking'}
				<Loader size={20} class="mt-0.5 shrink-0 animate-spin text-soft" aria-hidden="true" />Es wird nach OS-Updates gesucht …
			{:else}
				<span>Ob es OS-Updates gibt, ist unbekannt. <span class="text-soft">{os.reason}</span></span>
			{/if}
		</p>
	{/if}

	{#if latest}
		{const look = $derived(looks[latest.state])}
		{const back = $derived(latest.state === 'running' ? '' : wayBack(latest))}
		<div class="mt-4 rounded-2xl border border-line p-4" aria-label="Letzter Lauf" role="group">
			<div class="flex items-start gap-3">
				<look.icon size={22} class="mt-0.5 shrink-0 {look.css}" aria-hidden="true" />
				<div class="min-w-0 flex-1" aria-live="polite">
					<p class="font-semibold wrap-anywhere">{summary(latest)}</p>
					{#if latest.problem}<p class="mt-0.5 text-soft">{latest.problem.hint}</p>{/if}
					{#if latest.rebootRequired && latest.state === 'done'}
						<p class="mt-0.5">Der Container möchte neu gestartet werden.</p>
					{/if}
					{#if latest.state === 'done' && latest.verified === null}
						<p class="mt-0.5 text-soft">Ohne Funktionscheck, weil keine Adresse eingetragen ist.</p>
					{/if}
					{#if back}<p class="mt-0.5 text-soft wrap-anywhere">{back}</p>{/if}
					<p class="mt-0.5 text-sm text-soft">
						{jobName(latest)} · {formatShortDate(latest.startedAt)}{latest.endedAt ? ` · ${formatSpan(latest.endedAt - latest.startedAt)}` : ''}
					</p>
				</div>
			</div>

			{#if latest.state !== 'done'}
				<ol class="mt-4 grid grid-cols-2 gap-2 sm:flex sm:gap-6">
					{#each stepsOf(latest) as step, index (step)}
						{const state = $derived(stepState(latest, index))}
						<li class="flex items-center gap-1.5 text-sm {state === 'open' ? 'text-soft' : 'font-medium'}" aria-current={state === 'now' ? 'step' : undefined}>
							{#if state === 'done'}<Check size={16} class="text-good" aria-label="Erledigt:" />
							{:else if state === 'now'}<Loader size={16} class="animate-spin" aria-label="Läuft:" />
							{:else if state === 'failed'}<X size={16} class={latest.state === 'failed' ? 'text-bad' : 'text-warn'} aria-label="Hier war Schluss:" />
							{:else}<Dot size={16} class="opacity-40" aria-hidden="true" />{/if}
							{stepText[step]}
						</li>
					{/each}
				</ol>
			{/if}

			{#if update.rollback || (latest.problem && !running)}
				<div class="mt-4 flex flex-wrap gap-2">
					{#if update.rollback && !running}
						<button class="btn" disabled={sending} onclick={() => dialog?.showModal()}><Undo size={18} aria-hidden="true" />Zurückrollen …</button>
					{/if}
					{#if latest.problem && !running}
						<form method="POST" action="?/seen" {@attach fromAction(enhance, () => submit)}>
							<input type="hidden" name="csrf" value={csrf} />
							<input type="hidden" name="job" value={latest.id} />
							<button class="btn bg-transparent text-soft" disabled={sending}>Nicht mehr melden</button>
						</form>
					{/if}
				</div>
			{/if}

			{#if latest.problem}
				<details class="mt-3 text-sm text-soft">
					<summary class="py-1">Originalmeldung</summary>
					<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{latest.problem.detail}</p>
				</details>
			{/if}
			{#if running}
				<div class="mt-4">{#key latest.id}<JobLog vmid={service.vmid} job={latest.id} />{/key}</div>
				<p class="mt-2 text-sm text-soft">Du kannst die Seite schließen. Das Update läuft weiter.</p>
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
	{:else if !running}
		<form method="POST" action="?/update" class="mt-5" {@attach fromAction(enhance, () => submitUpdate)}>
			<input type="hidden" name="csrf" value={csrf} />
			<fieldset>
				<legend class="mb-2 text-soft">Vorher sichern</legend>
				<div class="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1">
					{#each choices as entry (entry)}
						<label class="grid min-h-11 place-items-center rounded-lg text-[0.9375rem] font-medium has-checked:bg-card has-disabled:text-soft has-disabled:line-through has-focus-visible:outline-2">
							<input class="sr-only" type="radio" name="backup" value={entry} checked={choice === entry} disabled={blocked[entry] !== null} onchange={() => (picked = entry)} />
							{backupText[entry].label}
						</label>
					{/each}
				</div>
			</fieldset>
			<p class="mt-2 text-sm text-soft">{blocked[choice] === null ? backupText[choice].hint : ''}{choice === 'backup' && update.storage ? ` Es landet auf ${update.storage}.` : ''}</p>
			{#if choice === 'backup' && update.bindMounts.length > 0}
				<p class="mt-1 text-sm">Nicht im Backup: <span class="font-mono wrap-anywhere">{update.bindMounts.join(', ')}</span></p>
			{/if}
			{#each choices as entry (entry)}
				{#if blocked[entry]}<p class="mt-1 text-sm text-soft wrap-anywhere">{blocked[entry]}</p>{/if}
			{/each}
			{#if choice !== update.choice}
				<label class="mt-2 flex min-h-11 items-center gap-3">
					<input class="size-6 shrink-0 accent-accent" type="checkbox" name="remember" />
					<span>Für diesen Dienst merken</span>
				</label>
			{/if}
			<div class="mt-4 flex flex-wrap items-center gap-3">
				{#if service.update}
					<button name="kind" value="app" class="btn {service.update.state === 'available' ? 'btn-main' : ''}" disabled={sending || cannotStart || blocked[choice] !== null}>
						<Update size={18} aria-hidden="true" />{sending ? 'Startet …' : 'Jetzt aktualisieren'}
					</button>
				{/if}
				{#if service.os}
					<button name="kind" value="os" class="btn {service.os.state === 'available' && service.update?.state !== 'available' ? 'btn-main' : ''}" disabled={sending || cannotStart || blocked[choice] !== null}>
						OS aktualisieren
					</button>
				{/if}
				{#if service.status !== 'running'}<span class="text-sm text-soft">Geht nur, wenn der Dienst läuft.</span>{/if}
			</div>
		</form>
	{/if}
	{#if message}<p class="mt-3 text-bad" role="alert">{message}</p>{/if}

	{#if older.length > 0}
		<details class="group mt-5 border-t border-line pt-3">
			<summary class="flex min-h-11 list-none items-center justify-between font-medium [&::-webkit-details-marker]:hidden">
				Frühere Läufe
				<ChevronDown size={20} class="text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<ul class="divide-y divide-line">
				{#each older as job (job.id)}
					{const look = $derived(looks[job.state])}
					<li class="py-3">
						<div class="flex items-start gap-3">
							<look.icon size={20} class="mt-0.5 shrink-0 {look.css}" aria-hidden="true" />
							<div class="min-w-0 flex-1">
								<p class="font-medium wrap-anywhere">{summary(job)}</p>
								<p class="text-sm text-soft">{jobName(job)} · {formatShortDate(job.startedAt)}{job.rolledBack ? ' · zurückgerollt' : ''}</p>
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
		<summary class="py-1 text-soft">Protokoll</summary>
		{#if open}<div class="mt-1"><JobLog vmid={service.vmid} job={job.id} /></div>{/if}
	</details>
{/snippet}

<dialog bind:this={dialog} class="floating m-auto w-[calc(100%-2rem)] max-w-md p-6" aria-labelledby="rollback-title" aria-describedby="rollback-text">
	<h2 id="rollback-title" class="text-xl font-semibold wrap-anywhere">{service.title} zurückrollen?</h2>
	<p id="rollback-text" class="mt-2 text-soft">
		Der Dienst kehrt zum Stand vor dem Update zurück. Alle Daten, die seitdem dazugekommen sind, gehen verloren.
		Dabei startet er neu.
	</p>
	{#if update.rollback}<p class="mt-2 font-mono text-sm text-soft wrap-anywhere">{update.rollback.snapshot}</p>{/if}
	<form method="POST" action="?/rollback" class="mt-6 grid grid-cols-2 gap-3" {@attach fromAction(enhance, () => submitRollback)}>
		<input type="hidden" name="csrf" value={csrf} />
		<input type="hidden" name="confirmed" value="1" />
		<input type="hidden" name="job" value={update.rollback?.job ?? ''} />
		<!-- svelte-ignore a11y_autofocus -->
		<button type="button" class="btn" autofocus onclick={() => dialog?.close()}>Abbrechen</button>
		<button class="btn btn-bad">Zurückrollen</button>
	</form>
</dialog>
