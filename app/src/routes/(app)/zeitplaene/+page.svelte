<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ScheduleForm from '#lib/components/ScheduleForm.svelte';
	import ScheduleHistory from '#lib/components/ScheduleHistory.svelte';
	import TimelineMark from '#lib/components/TimelineMark.svelte';
	import { kindText, scheduleBackupText } from '#lib/updates.ts';
	import { formatRun, scheduleTitle } from '#lib/schedules.ts';
	import { outcomeColor } from '#lib/timeline.ts';
	import type { RunOutcome, Schedule } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	/** Id of the schedule that is being changed, or "new" */
	let editing = $state<string | null>(null);
	let sending = $state(false);

	const names = ({ kind, vmids }: Schedule) =>
		vmids === null
			? kind === 'os' ? 'Alle mit OS-Updates' : 'Alle mit Updates'
			: vmids.map((vmid) => data.services.find((service) => service.vmid === vmid)?.title ?? `Container ${vmid} (gibt es nicht mehr)`).join(', ');
	const outcomes: [RunOutcome, string][] = [
		['ok', 'Alles aktualisiert'],
		['partly', 'Nicht alles aktualisiert'],
		['failed', 'Fehlgeschlagen'],
		['nothing', 'Nichts zu tun'],
		['missed', 'Nicht gestartet']
	];
	/** How the last run went. Nothing to do is as good as done. */
	function lightOf({ id, enabled }: Schedule): string {
		const last = data.runs[id]?.at(-1)?.outcome;
		return !enabled || !last ? 'var(--ink-soft)' : outcomeColor[last === 'nothing' ? 'ok' : last];
	}
	const busy = () => {
		sending = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			sending = false;
		};
	};
</script>

<svelte:head><title>Zeitpläne · ProxmoxManager</title></svelte:head>

<div class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-semibold tracking-tight">Zeitpläne</h1>
	<p class="mt-1 text-soft">Updates, die von selbst laufen.</p>

	{#if data.problem}<div class="card mt-6 p-5"><ProblemCard problem={data.problem} /></div>{/if}
	{#if data.missed}
		<form method="POST" action="?/seen" class="card mt-6 flex flex-wrap items-center justify-between gap-3 p-5" {@attach fromAction(enhance)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<p class="flex gap-2"><Warn size={20} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />Geplante Updates sind nicht gestartet. Der Grund steht unten.</p>
			<button class="btn">Verstanden</button>
		</form>
	{/if}

	<ul class="mt-6 grid gap-4" aria-label="Zeitpläne">
		{#each data.schedules as schedule (schedule.id)}
			<li class="card lit p-5 sm:p-6" style:--glow={lightOf(schedule)}>
				<p class="mb-2 inline-block rounded-lg bg-sunken px-2.5 py-0.5 text-sm font-medium">{kindText[schedule.kind]}</p>
				<h2 class="text-xl font-semibold {schedule.enabled ? '' : 'text-soft'}">{scheduleTitle(schedule)}</h2>
				<p class="mt-0.5 wrap-anywhere">{names(schedule)}</p>
				<p class="text-soft">{scheduleBackupText[schedule.backup].summary}{schedule.autoRollback ? ', bei Fehler automatisch zurückrollen' : ''}</p>
				<p class="mt-2 text-soft">
					{#if !schedule.enabled}Pausiert
					{:else if schedule.waiting}Wartet noch: {schedule.waiting}
					{:else if schedule.nextAt !== null}Nächster Lauf: {formatRun(schedule.nextAt, schedule.zone)}{/if}
				</p>
				{#if editing === schedule.id}
					<div class="mt-5 border-t border-line pt-5">
						<ScheduleForm {schedule} services={data.updatable} withoutCheck={data.withoutCheck} csrf={data.csrf} onsaved={() => (editing = null)} />
						<form method="POST" action="?/remove" class="mt-3" {@attach fromAction(enhance)}>
							<input type="hidden" name="csrf" value={data.csrf} />
							<input type="hidden" name="id" value={schedule.id} />
							<button class="btn bg-transparent px-0 text-bad">Zeitplan löschen</button>
						</form>
					</div>
				{/if}
				<div class="mt-4 flex flex-wrap gap-2">
					<form method="POST" action="?/run" {@attach fromAction(enhance, () => busy)}>
						<input type="hidden" name="csrf" value={data.csrf} />
						<input type="hidden" name="id" value={schedule.id} />
						<button class="btn" disabled={sending || data.bulkActive}><Play size={18} aria-hidden="true" />{data.bulkActive ? 'Updates laufen' : sending ? 'Wird geprüft …' : 'Jetzt ausführen'}</button>
					</form>
					<form method="POST" action="?/toggle" {@attach fromAction(enhance)}>
						<input type="hidden" name="csrf" value={data.csrf} />
						<input type="hidden" name="id" value={schedule.id} />
						<input type="hidden" name="enabled" value={schedule.enabled ? '0' : '1'} />
						<button class="btn">{schedule.enabled ? 'Pausieren' : 'Fortsetzen'}</button>
					</form>
					<button class="btn" onclick={() => (editing = editing === schedule.id ? null : schedule.id)}>{editing === schedule.id ? 'Schließen' : 'Bearbeiten'}</button>
				</div>
				{#if form && 'id' in form && form.id === schedule.id}<p class="mt-3 text-bad" role="alert">{form.message}</p>{/if}
				<ScheduleHistory {schedule} runs={data.runs[schedule.id] ?? []} now={data.now} running={data.bulkActive && schedule.last?.kind === 'started'} />
			</li>
		{:else}
			<li class="text-soft">Noch keiner angelegt.</li>
		{/each}
	</ul>

	{#if Object.values(data.runs).some((runs) => runs.length > 0)}
		<ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 px-1 text-sm text-soft" aria-label="Zeichen im Verlauf">
			{#each outcomes as [outcome, label] (outcome)}
				<li class="flex items-center gap-2"><TimelineMark {outcome} />{label}</li>
			{/each}
		</ul>
	{/if}

	{#if editing === 'new'}
		<section class="card mt-4 p-5 sm:p-6" aria-labelledby="new">
			<h2 id="new" class="section-title mb-4">Neuer Zeitplan</h2>
			<ScheduleForm services={data.updatable} withoutCheck={data.withoutCheck} csrf={data.csrf} onsaved={() => (editing = null)} />
		</section>
	{:else}
		<button class="btn btn-main mt-4" onclick={() => (editing = 'new')}>Neuer Zeitplan</button>
	{/if}

	<section class="mt-8 text-sm text-soft">
		<h2 class="font-medium text-ink">So läuft es ab</h2>
		<ul class="mt-1 grid list-disc gap-1 pl-5">
			<li>Container ohne neue oder mit unbekannter Version bleiben unberührt.</li>
			<li>„Apps“ aktualisiert die App im Container, „OS“ die Pakete von Debian oder Ubuntu darunter. Danach startet der Container neu, wenn das nötig ist.</li>
			<li>Laufen gerade andere Updates oder ein Backup, wartet der Zeitplan bis zu 2 Stunden. Geht es dann immer noch nicht, startet er erst zum nächsten Termin wieder, und die Startseite meldet es.</li>
			<li>Automatisch zurückgerollt wird nur, wenn du es im Zeitplan einschaltest. Sonst findest du den Knopf beim Dienst.</li>
			<li>Eine Version, die zurückgerollt werden musste, überspringen die Zeitpläne. Die nächste probieren sie wieder.</li>
		</ul>
	</section>
</div>
