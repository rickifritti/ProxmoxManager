<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Plus from '@lucide/svelte/icons/plus';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ScheduleForm from '#lib/components/ScheduleForm.svelte';
	import ScheduleHistory from '#lib/components/ScheduleHistory.svelte';
	import TimelineMark from '#lib/components/TimelineMark.svelte';
	import { t } from '#lib/i18n/index.ts';
	import { formatRun, scheduleTitle } from '#lib/schedules.ts';
	import { outcomeColor } from '#lib/timeline.ts';
	import type { RunOutcome, Schedule } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const text = t().schedules;
	/** Id of the schedule that is being changed, or "new" */
	let editing = $state<string | null>(null);
	let sending = $state(false);

	const names = ({ kind, vmids }: Schedule) =>
		vmids === null
			? text.all[kind]
			: vmids.map((vmid) => data.services.find((service) => service.vmid === vmid)?.title ?? text.gone(vmid)).join(', ');
	const outcomes: RunOutcome[] = ['ok', 'partly', 'failed', 'nothing', 'missed'];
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

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>

<div>
	<div class="flex items-center justify-between gap-4">
		<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>
		{#if editing !== 'new'}<button class="btn btn-main -my-1 shrink-0" onclick={() => (editing = 'new')}><Plus size={18} aria-hidden="true" />{text.create}</button>{/if}
	</div>
	<p class="mt-1 text-soft">{text.text}</p>

	{#if data.problem}<div class="card mt-6 p-5"><ProblemCard problem={data.problem} /></div>{/if}
	{#if data.missed}
		<form method="POST" action="?/seen" class="card mt-6 flex flex-wrap items-center justify-between gap-3 p-5" {@attach fromAction(enhance)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<p class="flex gap-2"><Warn size={20} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />{text.missed}</p>
			<button class="btn">{text.understood}</button>
		</form>
	{/if}

	{#if editing === 'new'}
		<section class="card mt-6 p-5 sm:p-6" aria-labelledby="new">
			<div class="mb-4 flex items-center justify-between gap-3">
				<h2 id="new" class="section-title">{text.create}</h2>
				<button class="btn" onclick={() => (editing = null)}>{t().general.cancel}</button>
			</div>
			<ScheduleForm services={data.updatable} withoutCheck={data.withoutCheck} csrf={data.csrf} onsaved={() => (editing = null)} />
		</section>
	{/if}

	<ul class="mt-6 grid gap-4" aria-label={text.title}>
		{#each data.schedules as schedule (schedule.id)}
			<li class="card lit p-5 sm:p-6" style:--glow={lightOf(schedule)}>
				<p class="mb-2 inline-block rounded-lg bg-sunken px-2.5 py-0.5 text-sm font-medium">{t().updates.kinds[schedule.kind]}</p>
				<h2 class="text-xl font-semibold {schedule.enabled ? '' : 'text-soft'}">{scheduleTitle(schedule)}</h2>
				<p class="mt-0.5 wrap-anywhere">{names(schedule)}</p>
				<p class="text-soft">{t().updates.backups[schedule.backup].summary}{schedule.autoRollback ? `, ${text.undoes}` : ''}</p>
				<p class="mt-2 text-soft">
					{#if !schedule.enabled}{text.paused}
					{:else if schedule.waiting}{text.stillWaiting(schedule.waiting)}
					{:else if schedule.nextAt !== null}{text.next(formatRun(schedule.nextAt, schedule.zone))}{/if}
				</p>
				{#if editing === schedule.id}
					<div class="mt-5 border-t border-line pt-5">
						<ScheduleForm {schedule} services={data.updatable} withoutCheck={data.withoutCheck} csrf={data.csrf} onsaved={() => (editing = null)} />
						<form method="POST" action="?/remove" class="mt-3" {@attach fromAction(enhance)}>
							<input type="hidden" name="csrf" value={data.csrf} />
							<input type="hidden" name="id" value={schedule.id} />
							<button class="btn bg-transparent px-0 text-bad">{text.remove}</button>
						</form>
					</div>
				{/if}
				<div class="mt-4 flex flex-wrap gap-2">
					<form method="POST" action="?/run" {@attach fromAction(enhance, () => busy)}>
						<input type="hidden" name="csrf" value={data.csrf} />
						<input type="hidden" name="id" value={schedule.id} />
						<button class="btn" disabled={sending || data.bulkActive}><Play size={18} aria-hidden="true" />{data.bulkActive ? text.updatesRunning : sending ? t().general.checking : text.runNow}</button>
					</form>
					<form method="POST" action="?/toggle" {@attach fromAction(enhance)}>
						<input type="hidden" name="csrf" value={data.csrf} />
						<input type="hidden" name="id" value={schedule.id} />
						<input type="hidden" name="enabled" value={schedule.enabled ? '0' : '1'} />
						<button class="btn">{schedule.enabled ? text.pause : text.resume}</button>
					</form>
					<button class="btn" onclick={() => (editing = editing === schedule.id ? null : schedule.id)}>{editing === schedule.id ? t().general.close : text.edit}</button>
				</div>
				{#if form && 'id' in form && form.id === schedule.id}<p class="mt-3 text-bad" role="alert">{form.message}</p>{/if}
				<ScheduleHistory {schedule} runs={data.runs[schedule.id] ?? []} now={data.now} running={data.bulkActive && schedule.last?.kind === 'started'} />
			</li>
		{:else}
			<li class="text-soft">{text.none}</li>
		{/each}
	</ul>

	{#if Object.values(data.runs).some((runs) => runs.length > 0)}
		<ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 px-1 text-sm text-soft" aria-label={text.marksLabel}>
			{#each outcomes as outcome (outcome)}
				<li class="flex items-center gap-2"><TimelineMark {outcome} />{text.outcomes[outcome]}</li>
			{/each}
		</ul>
	{/if}

	<section class="mt-8 text-sm text-soft">
		<h2 class="font-medium text-ink">{text.howTitle}</h2>
		<ul class="mt-1 grid list-disc gap-1 pl-5">
			{#each text.how as line (line)}<li>{line}</li>{/each}
		</ul>
	</section>
</div>
