<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/x';
	import { resolve } from '$app/paths';
	import { formatMoment } from '#lib/format.ts';
	import { axisOf, NOW_AT, runsText, spread, upcoming } from '#lib/schedule-axis.ts';
	import { formatRun } from '#lib/schedules.ts';
	import type { Schedule, ScheduleRun, ScheduleRunItem } from '#lib/types.ts';
	import { osResult } from '#lib/updates.ts';
	import RunMark from './RunMark.svelte';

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
	const axis = $derived(axisOf[schedule.repeat]);

	const good = ({ state }: ScheduleRunItem) => state === 'done';
	function detail(item: ScheduleRunItem): string {
		if (item.problem) return item.problem;
		if (item.packages !== undefined) return osResult(item);
		if (item.change) return `${item.change.from} → ${item.change.to}`;
		return good(item) ? 'Fertig, gleiche Version' : 'Nicht aktualisiert';
	}
	const name = (run: ScheduleRun) => `${formatRun(run.at, schedule.zone)}: ${run.outcome === 'missed' ? 'Ausgefallen. ' : ''}${run.text}`;
</script>

<section class="mt-5 border-t border-line pt-4" aria-label="Verlauf">
	<div class="flex flex-wrap items-baseline justify-between gap-x-4">
		<h3 class="font-medium">Verlauf</h3>
		<p class="text-sm text-soft">{runsText(runs)}</p>
	</div>

	<div class="relative mt-2 h-11" bind:clientWidth={width}>
		<span class="absolute top-1/2 left-0 h-0.5 -translate-y-1/2 rounded-full bg-line" style:width={percent(NOW_AT)}></span>
		<span class="absolute top-1/2 right-0 border-t-2 border-dotted border-line {schedule.enabled ? '' : 'opacity-40'}" style:left={percent(NOW_AT)}></span>
		<span class="absolute inset-y-1.5 w-0.5 -translate-x-1/2 rounded-full bg-accent" style:left={percent(NOW_AT)}></span>

		{#each marks as { run, place } (run.id)}
			<button
				type="button"
				class="absolute inset-y-0 grid w-[18px] -translate-x-1/2 place-items-center rounded-md"
				style:left={percent(place)}
				aria-pressed={shown?.run.id === run.id}
				aria-label={name(run)}
				title={name(run)}
				onclick={() => (chosen = { id: run.id, latest })}
			>
				<RunMark outcome={run.outcome} selected={shown?.run.id === run.id} />
			</button>
		{/each}
		{#if running}
			<span class="absolute top-1/2 grid size-6 -translate-1/2 place-items-center rounded-full bg-card" style:left={percent(NOW_AT)}><Loader size={20} class="animate-spin text-accent" aria-hidden="true" /></span>
		{/if}
		{#each next as { at, place } (at)}
			<span class="absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 border-soft/60 bg-card" style:left={percent(place)} title={formatRun(at, schedule.zone)}></span>
		{/each}
	</div>
	<div class="relative flex justify-between text-xs text-soft">
		<span>{axis.from}</span>
		<span class="absolute -translate-x-1/2 font-medium text-ink" style:left={percent(NOW_AT)}>jetzt</span>
		<span class="max-sm:hidden">{axis.to}</span>
	</div>

	{#if shown}
		{const { run, place } = $derived(shown)}
		<div class="relative mt-3 rounded-xl bg-sunken px-4 py-3" aria-live="polite">
			<span class="absolute -top-1.5 size-3 -translate-x-1/2 rotate-45 rounded-[2px] bg-sunken" style:left="clamp(1rem, {percent(place)}, calc(100% - 1rem))"></span>
			<p>
				<span class="font-medium">{run.outcome === 'missed' ? 'Ausgefallen' : run.id === newest?.id ? 'Zuletzt' : 'Lauf'}: {run.id === newest?.id ? formatMoment(run.at) : formatRun(run.at, schedule.zone)}</span>
				<span class="text-soft">· {run.text}</span>
			</p>
			{#if run.items.length > 0}
				<ul class="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
					{#each run.items.toSorted((a, b) => Number(good(a)) - Number(good(b))) as item (item.vmid)}
						<li class="flex gap-2 text-sm">
							{#if good(item)}<Check size={16} class="mt-0.5 shrink-0 text-good" aria-hidden="true" />
							{:else if item.state === 'failed' || item.state === 'interrupted'}<X size={16} class="mt-0.5 shrink-0 text-bad" aria-hidden="true" />
							{:else}<span class="mt-0.5 grid size-4 shrink-0 place-items-center font-bold text-warn" aria-hidden="true">!</span>{/if}
							<span class="min-w-0 wrap-anywhere">
								<a class="font-medium hover:underline" href={resolve('/(app)/dienst/[vmid=vmid]#update', { vmid: String(item.vmid) })}>{item.title}</a>
								<span class="text-soft">{detail(item)}</span>
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{:else}
		<p class="mt-3 text-sm text-soft">{running ? 'Läuft gerade. Das Ergebnis erscheint hier.' : 'Noch kein Lauf. Danach siehst du hier, ob alles geklappt hat.'}</p>
	{/if}
</section>
