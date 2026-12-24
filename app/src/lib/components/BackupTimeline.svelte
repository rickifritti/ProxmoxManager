<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { backupNights, backupReason, type BackupNight, type BackupRow } from '#lib/backups.ts';
	import type { FailedJob, RunOutcome } from '#lib/types.ts';
	import RunMark from './RunMark.svelte';

	let { rows, failedJobs }: { rows: BackupRow[]; failedJobs: FailedJob[] } = $props();

	// The server may be in another time zone, where a backup at night belongs to another day.
	let mounted = $state(false);
	onMount(() => (mounted = true));

	/** The day that was tapped. Without one the newest day with a result is shown. */
	let chosen = $state<number | null>(null);
	const nights = $derived(backupNights(rows, failedJobs));
	const today = $derived(nights.at(-1)!);
	const shown = $derived(nights.find(({ at }) => at === chosen) ?? nights.findLast(({ outcome }) => outcome !== 'nothing') ?? today);
	const colors: Record<RunOutcome, string> = { ok: 'var(--good)', partly: 'var(--warn-fill)', failed: 'var(--bad)', missed: 'var(--warn-fill)', nothing: 'var(--ink-soft)' };
	/** The line takes on the colour of each day it passes. */
	const beam = $derived(`linear-gradient(to right, ${nights.map(({ outcome }, index) => `${outcome === 'nothing' ? 'var(--line)' : colors[outcome]} ${place(index)}`).join(', ')})`);
	const place = (index: number) => `${(((index + 0.5) / nights.length) * 100).toFixed(2)}%`;

	const date = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' });
	const nameOf = (night: BackupNight) =>
		night === today ? 'Heute' : night === nights.at(-2) ? 'Gestern' : date.format(night.at * 1000);
	function text({ good, failed, jobs, unsure }: BackupNight): string {
		if (good.length === rows.length) return rows.length === 1 ? 'geklappt' : `alle ${rows.length} geklappt`;
		const parts = [good.length > 0 ? `${good.length} geklappt` : '', failed.length > 0 ? `${failed.length} fehlgeschlagen` : ''].filter(Boolean);
		if (parts.length > 0) return parts.join(', ');
		if (jobs.length > 0) return 'Auftrag gescheitert';
		return unsure.length === rows.length ? 'gerade unbekannt' : 'kein Backup gefunden';
	}
	function names(list: BackupRow[]): string {
		const more = list.length - 5;
		return more > 1 ? `${list.slice(0, 5).map((row) => row.title).join(', ')} und ${more} weitere` : list.map((row) => row.title).join(', ');
	}
</script>

{#key mounted}
	<div class="mt-3" role="group" aria-label="Verlauf">
		<div class="relative flex h-14">
			<span class="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full opacity-40 blur-[6px]" style:background={beam}></span>
			<span class="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full" style:background={beam}></span>
			<!-- Light that falls from the chosen day onto its details -->
			<span class="absolute top-1/2 -bottom-7 w-10 -translate-x-1/2 transition-[left] duration-300" style:left={place(nights.indexOf(shown))} style:background="linear-gradient(color-mix(in oklab, {colors[shown.outcome]}, transparent 60%), transparent)" style:clip-path="polygon(46% 0, 54% 0, 100% 100%, 0 100%)"></span>
			{#each nights as night (night.at)}
				{const label = $derived(`${nameOf(night)}: ${text(night)}`)}
				{const trouble = $derived(night.outcome === 'partly' || night.outcome === 'failed')}
				<button type="button" class="group relative grid flex-1 place-items-center rounded-md" aria-pressed={shown === night} aria-label={label} title={label} onclick={() => (chosen = night.at)} style:--glow={colors[night.outcome]}>
					{#if night === today && night.outcome !== 'nothing'}<span class="col-start-1 row-start-1 size-4 animate-ping rounded-full bg-(--glow) opacity-30 [animation-duration:2.5s]"></span>{/if}
					<span
						class="glow col-start-1 row-start-1 grid place-items-center rounded-full border-(--glow) transition-all duration-200 group-hover:scale-125
							{shown === night ? 'size-6 border-[3px] bg-card' : night.outcome === 'nothing' ? 'size-2 bg-(--glow)' : trouble ? 'size-3.5 bg-(--glow)' : 'size-3 border-[2.5px] bg-card'}"
					>
						{#if shown === night}<span class="size-2 rounded-full bg-(--glow)"></span>{/if}
					</span>
				</button>
			{/each}
		</div>
		<div class="relative h-4 text-xs text-soft">
			<span class="absolute left-0">vor 2 Wochen</span>
			<span class="absolute -translate-x-1/2 font-medium text-ink" style:left={place(nights.length - 1)}>heute</span>
		</div>

		<div class="relative mt-3 rounded-xl border px-4 py-3" aria-live="polite" style:border-color="color-mix(in oklab, var(--line), {colors[shown.outcome]} 45%)" style:background="color-mix(in oklab, var(--card), {colors[shown.outcome]} 6%)">
			<p><span class="font-medium">{nameOf(shown)}</span> <span class="text-soft">· {text(shown)}</span></p>
			{#each shown.jobs as job (`${job.node}-${job.at}`)}
				<p class="mt-1.5 text-sm">Der Auftrag auf {job.node} ist gescheitert. <span class="text-soft">{backupReason(job.error)}</span></p>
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
				{#if shown.without.length > 0}<p class="mt-1.5 text-sm text-soft">{shown === today ? 'Heute noch ohne Backup' : 'Ohne Backup an dem Tag'}: {names(shown.without)}</p>{/if}
				{#if shown.unsure.length > 0}<p class="mt-1.5 text-sm text-soft">Gerade unbekannt: {names(shown.unsure)}</p>{/if}
			{/if}
		</div>
	</div>
{/key}
