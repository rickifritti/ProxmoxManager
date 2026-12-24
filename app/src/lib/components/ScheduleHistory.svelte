<script lang="ts">
	import Loader from '@lucide/svelte/icons/loader-circle';
	import { resolve } from '$app/paths';
	import { formatMoment } from '#lib/format.ts';
	import { axisOf, NOW_AT, outcomeOf, runsText, spread, upcoming } from '#lib/schedule-axis.ts';
	import { formatRun } from '#lib/schedules.ts';
	import { beamOf, outcomeColor } from '#lib/timeline.ts';
	import type { Schedule, ScheduleRun, ScheduleRunItem } from '#lib/types.ts';
	import { osResult } from '#lib/updates.ts';
	import RunMark from './RunMark.svelte';
	import TimelineDetail from './TimelineDetail.svelte';
	import TimelineLight from './TimelineLight.svelte';
	import TimelineMark from './TimelineMark.svelte';

	let { schedule, runs, now, running }: { schedule: Schedule; runs: ScheduleRun[]; now: number; running: boolean } = $props();

	/** Room for one mark, in pixels */
	const MARK = 18;
	let width = $state(640);
	/** The run that was tapped. It counts until there is something newer to see. */
	let chosen = $state<{ id: number; latest: string } | null>(null);

	const gap = $derived(MARK / Math.max(width, 200));
	const marks = $derived(spread(runs, now, schedule.repeat, gap));
	const next = $derived(upcoming(schedule, now, gap));
	const newest = $derived(runs.at(-1));
	const latest = $derived(`${newest?.id} ${running}`);
	const shown = $derived(marks.find(({ run }) => run.id === chosen?.id && chosen.latest === latest) ?? (running ? undefined : marks.at(-1)));
	const percent = (place: number) => `${(place * 100).toFixed(2)}%`;
	/** The line begins with the first run and ends at the present. A run with nothing to do does not change its colour. */
	const beam = $derived.by(() => {
		const stops = marks.filter(({ run }) => run.outcome !== 'nothing').map(({ run, place }) => ({ color: outcomeColor[run.outcome], place: place / NOW_AT }));
		const first = (marks[0]?.place ?? 0) / NOW_AT;
		return beamOf(stops.length === 0 ? [] : [{ color: 'var(--line)', place: 0 }, { color: 'var(--line)', place: Math.max(0, first - 0.04) }, { ...stops[0]!, place: first }, ...stops]);
	});
	const axis = $derived(axisOf[schedule.repeat]);

	const good = ({ state }: ScheduleRunItem) => state === 'done';
	function detail(item: ScheduleRunItem): string {
		if (item.problem) return item.problem;
		if (item.packages !== undefined) return osResult(item);
		if (item.change) return `${item.change.from} → ${item.change.to}`;
		return good(item) ? 'Fertig, gleiche Version' : 'Nicht aktualisiert';
	}
	const name = (run: ScheduleRun) => `${formatRun(run.at, schedule.zone)}: ${run.outcome === 'missed' ? 'Nicht gestartet. ' : ''}${run.text}`;
</script>

<section class="mt-5 border-t border-line pt-4" aria-label="Verlauf">
	<div class="flex flex-wrap items-baseline justify-between gap-x-4">
		<h3 class="font-medium">Verlauf</h3>
		<p class="text-sm text-soft">{runsText(runs)}</p>
	</div>

	<div class="relative mt-1 h-14" bind:clientWidth={width}>
		<span class="absolute top-1/2 left-0 h-2 -translate-y-1/2 rounded-full opacity-20 blur-[5px]" style:width={percent(NOW_AT)} style:background={beam}></span>
		<span class="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full {schedule.enabled ? 'opacity-75' : 'opacity-50'}" style:width={percent(NOW_AT)} style:background={beam}></span>
		<span class="absolute top-1/2 right-0 border-t-2 border-dotted border-line {schedule.enabled ? '' : 'opacity-40'}" style:left={percent(NOW_AT)}></span>
		<span class="glow absolute inset-y-2.5 w-[3px] -translate-x-1/2 rounded-full bg-accent" style:--glow="var(--accent)" style:left={percent(NOW_AT)}></span>
		{#if shown}<TimelineLight color={outcomeColor[shown.run.outcome]} left={percent(shown.place)} />{/if}

		{#each marks as { run, place } (run.id)}
			<button
				type="button"
				class="group absolute inset-y-0 grid w-[18px] -translate-x-1/2 place-items-center rounded-md"
				style:left={percent(place)}
				aria-pressed={shown?.run.id === run.id}
				aria-label={name(run)}
				title={name(run)}
				onclick={() => (chosen = { id: run.id, latest })}
			>
				<TimelineMark outcome={run.outcome} selected={shown?.run.id === run.id} />
			</button>
		{/each}
		{#if running}
			<span class="absolute top-1/2 size-6 -translate-1/2 animate-ping rounded-full bg-accent opacity-20 [animation-duration:2s]" style:left={percent(NOW_AT)}></span>
			<span class="glow absolute top-1/2 grid size-6 -translate-1/2 place-items-center rounded-full bg-card" style:--glow="var(--accent)" style:left={percent(NOW_AT)}><Loader size={18} class="animate-spin text-accent" aria-hidden="true" /></span>
		{/if}
		{#each next as { at, place }, index (at)}
			<span class="absolute top-1/2 grid -translate-1/2 place-items-center" style:left={percent(place)} title={formatRun(at, schedule.zone)}>
				<!-- The next one breathes, the ones after it wait. -->
				{#if index === 0 && !running}<span class="col-start-1 row-start-1 size-4 animate-ping rounded-full bg-accent opacity-15 [animation-duration:3s]"></span>{/if}
				<span class="col-start-1 row-start-1 size-2.5 rounded-full border-2 bg-card {index === 0 ? 'border-accent' : 'border-soft/60'}"></span>
			</span>
		{/each}
	</div>
	<div class="relative flex justify-between text-xs text-soft">
		<span>{axis.from}</span>
		<span class="absolute -translate-x-1/2 font-medium text-ink" style:left={percent(NOW_AT)}>jetzt</span>
		<span class="max-sm:hidden">{axis.to}</span>
	</div>

	{#if shown}
		{const { run } = $derived(shown)}
		<TimelineDetail color={outcomeColor[run.outcome]}>
			<p>
				<span class="font-medium">{run.outcome === 'missed' ? 'Nicht gestartet' : run.id === newest?.id ? 'Zuletzt' : 'Lauf'}: {run.id === newest?.id ? formatMoment(run.at) : formatRun(run.at, schedule.zone)}</span>
				<span class="text-soft">· {run.text}</span>
			</p>
			{#if run.items.length > 0}
				<ul class="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
					{#each run.items.toSorted((a, b) => Number(good(a)) - Number(good(b))) as item (item.vmid)}
						<li class="flex gap-2 text-sm">
							<span class="grid h-5 w-4 shrink-0 place-items-center"><RunMark outcome={outcomeOf([item])} /></span>
							<span class="min-w-0 wrap-anywhere">
								<a class="font-medium hover:underline" href={resolve('/(app)/dienst/[vmid=vmid]#update', { vmid: String(item.vmid) })}>{item.title}</a>
								<span class="text-soft">{detail(item)}</span>
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</TimelineDetail>
	{:else}
		<p class="mt-3 text-sm text-soft">{running ? 'Läuft gerade. Das Ergebnis erscheint hier.' : 'Noch kein Lauf. Danach siehst du hier, ob alles geklappt hat.'}</p>
	{/if}
</section>
