<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { dayMonth, locale, t } from '#lib/i18n/index.ts';
	import { backupNights, backupReason, type BackupNight, type BackupRow } from '#lib/backups.ts';
	import { beamOf, outcomeColor } from '#lib/timeline.ts';
	import type { FailedJob } from '#lib/types.ts';
	import RunMark from './RunMark.svelte';
	import TimelineDetail from './TimelineDetail.svelte';
	import TimelineLight from './TimelineLight.svelte';
	import TimelineMark from './TimelineMark.svelte';

	let { rows, failedJobs }: { rows: BackupRow[]; failedJobs: FailedJob[] } = $props();

	const { timeline: text, legend, days: { unknown } } = t().backups;
	// The server may be in another time zone, where a backup at night belongs to another day.
	let mounted = $state(false);
	onMount(() => (mounted = true));

	/** The day that was tapped. Without one the newest day with a result is shown. */
	let chosen = $state<number | null>(null);
	const nights = $derived(backupNights(rows, failedJobs));
	const today = $derived(nights.at(-1)!);
	const shown = $derived(nights.find(({ at }) => at === chosen) ?? nights.findLast(({ outcome }) => outcome !== 'nothing') ?? today);
	const color = $derived(outcomeColor[shown.outcome]);
	const middle = (index: number) => (index + 0.5) / nights.length;
	const place = (index: number) => `${(middle(index) * 100).toFixed(2)}%`;
	const beam = $derived(beamOf(nights.map(({ outcome }, index) => ({ color: outcome === 'nothing' ? 'var(--line)' : outcomeColor[outcome], place: middle(index) }))));

	const date = new Intl.DateTimeFormat(locale(), { weekday: 'long', ...dayMonth() });
	const nameOf = (night: BackupNight) =>
		night === today ? t().general.today : night === nights.at(-2) ? t().general.yesterday : date.format(night.at * 1000);
	function resultOf({ good, failed, jobs, unsure }: BackupNight): string {
		if (good.length === rows.length) return text.allGood(rows.length);
		const parts = [good.length > 0 ? text.good(good.length) : '', failed.length > 0 ? text.failed(failed.length) : ''].filter(Boolean);
		if (parts.length > 0) return parts.join(', ');
		if (jobs.length > 0) return text.jobFailed;
		return unsure.length === rows.length ? unknown : legend.none;
	}
	function names(list: BackupRow[]): string {
		const more = list.length - 5;
		const join = (some: BackupRow[]) => some.map((row) => row.title).join(', ');
		return more > 1 ? text.names(join(list.slice(0, 5)), more) : join(list);
	}
</script>

{#key mounted}
	<div class="mt-3" role="group" aria-label={text.label}>
		<div class="relative flex h-14">
			<span class="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full opacity-20 blur-[5px]" style:background={beam}></span>
			<span class="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full opacity-75" style:background={beam}></span>
			<TimelineLight {color} left={place(nights.indexOf(shown))} />
			{#each nights as night (night.at)}
				{const label = $derived(`${nameOf(night)}: ${resultOf(night)}`)}
				<button type="button" class="group relative grid flex-1 place-items-center rounded-md" aria-pressed={shown === night} aria-label={label} title={label} onclick={() => (chosen = night.at)}>
					<TimelineMark outcome={night.outcome} selected={shown === night} pulse={night === today && night.outcome !== 'nothing'} />
				</button>
			{/each}
		</div>
		<div class="relative h-4 text-xs text-soft">
			<span class="absolute left-0">{text.from}</span>
			<span class="absolute -translate-x-1/2 font-medium text-ink" style:left={place(nights.length - 1)}>{text.today}</span>
		</div>

		<TimelineDetail {color}>
			<p><span class="font-medium">{nameOf(shown)}</span> <span class="text-soft">· {resultOf(shown)}</span></p>
			{#each shown.jobs as job (`${job.node}-${job.at}`)}
				<p class="mt-1.5 text-sm">{text.job(job.node)} <span class="text-soft">{backupReason(job.error)}</span></p>
			{/each}
			{#if shown.failed.length > 0}
				<ul class="mt-1.5 grid gap-1.5">
					{#each shown.failed as { row, error } (row.vmid)}
						<li class="flex gap-2 text-sm">
							<span class="grid h-5 w-4 shrink-0 place-items-center"><RunMark outcome="failed" /></span>
							<span class="min-w-0 wrap-anywhere">
								<a class="font-medium hover:underline" href={resolve('/(app)/dienst/[vmid=vmid]#backups', { vmid: String(row.vmid) })}>{row.title}</a>
								<span class="text-soft">{backupReason(error)}</span>
							</span>
						</li>
					{/each}
				</ul>
			{/if}
			{#if shown.outcome !== 'nothing'}
				{#if shown.without.length > 0}<p class="mt-1.5 text-sm text-soft">{shown === today ? text.withoutToday(names(shown.without)) : text.without(names(shown.without))}</p>{/if}
				{#if shown.unsure.length > 0}<p class="mt-1.5 text-sm text-soft">{text.unsure(names(shown.unsure))}</p>{/if}
			{/if}
		</TimelineDetail>
	</div>
{/key}
