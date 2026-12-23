<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Clock from '@lucide/svelte/icons/clock';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Skip from '@lucide/svelte/icons/circle-minus';
	import Undo from '@lucide/svelte/icons/undo-2';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { fromAction } from 'svelte/attachments';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatShortDate, formatSpan } from '#lib/format.ts';
	import type { BulkItem, BulkRun } from '#lib/types.ts';
	import JobSteps from './JobSteps.svelte';
	import { backupText, osResult, resultText, runShare } from '#lib/updates.ts';

	let { run, csrf }: { run: BulkRun; csrf: string } = $props();

	const active = $derived(run.endedAt === null);
	const finished = $derived(run.items.filter((item) => item.state !== 'waiting' && item.state !== 'running').length);
	const share = $derived(Math.round(runShare(run) * 100));
	const allGood = $derived(run.items.every((item) => item.state === 'done'));

	const looks = {
		waiting: { icon: Clock, css: 'text-soft', label: 'Wartet' },
		running: { icon: Loader, css: 'animate-spin', label: 'Läuft' },
		done: { icon: Check, css: 'text-good', label: 'Aktualisiert' },
		needs_input: { icon: Warn, css: 'text-warn', label: 'Bitte selbst machen' },
		rolled_back: { icon: Undo, css: 'text-warn', label: 'Zurückgerollt' },
		failed: { icon: X, css: 'text-bad', label: 'Fehlgeschlagen' },
		interrupted: { icon: Warn, css: 'text-warn', label: 'Unterbrochen' },
		skipped: { icon: Skip, css: 'text-soft', label: 'Übersprungen' }
	};
	function detail(item: BulkItem): string {
		if (item.problem) return item.problem.title === looks[item.state].label ? item.problem.hint : `${item.problem.title}. ${item.problem.hint}`;
		if (item.state === 'done' && run.kind === 'os') return osResult(item);
		if (item.state === 'done') {
			const text = item.change ? `Von ${item.change.from} auf ${item.change.to}` : 'Fertig, die Version hat sich nicht geändert';
			return item.rebootRequired ? `${text}. Der Container möchte neu gestartet werden.` : text;
		}
		return item.backup === 'none' ? 'Ohne Sicherung' : `Mit ${backupText[item.backup].label}`;
	}
</script>

<section class="card mt-6 overflow-hidden" aria-label={active ? 'Laufende Updates' : 'Letzter Lauf'}>
	<div class="flex flex-wrap items-start gap-x-4 gap-y-3 p-5 sm:p-6">
		<div class="min-w-0 flex-1 basis-44" aria-live="polite">
			<h2 class="text-xl font-semibold">{run.kind === 'os' ? 'OS: ' : ''}
				{#if active}{finished} von {run.items.length} erledigt{:else}{resultText(run.items)}{/if}
			</h2>
			<p class="mt-0.5 text-soft">
				{#if !active}
					{run.schedule ? 'Nach Zeitplan, ' : ''}{formatShortDate(run.startedAt)} · {formatSpan(run.endedAt! - run.startedAt)}{allGood ? '' : ' · Details stehen beim jeweiligen Dienst.'}
				{:else if run.cancelled}
					Abgebrochen. Der laufende Container wird noch fertig.
				{:else if run.note}
					{run.note}
				{:else}
					Einer nach dem anderen. Du kannst die Seite schließen, es läuft weiter.
				{/if}
			</p>
		</div>
		{#if !active || !run.cancelled}
			<form method="POST" action="?{page.url.searchParams.get('art') === 'os' ? 'art=os&' : ''}/{active ? 'cancel' : 'dismiss'}" {@attach fromAction(enhance)}>
				<input type="hidden" name="csrf" value={csrf} />
				<button class="btn">{active ? 'Abbrechen' : 'Ausblenden'}</button>
			</form>
		{/if}
	</div>
	{#if active}
		<div class="px-5 pb-5 sm:px-6 sm:pb-6">
			<div class="h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Fortschritt" aria-valuemin="0" aria-valuemax="100" aria-valuenow={share}>
				<div class="h-full rounded-full bg-accent transition-[width] duration-700" style:width="{Math.max(share, 2)}%"></div>
			</div>
		</div>
	{/if}
	<ul class="divide-y divide-line border-t border-line">
		{#each run.items as item (item.vmid)}
			{const look = $derived(looks[item.state])}
			<li>
				<a class="flex items-start gap-3 px-5 py-3.5 hover:bg-sunken/50 sm:px-6" href={resolve('/(app)/dienst/[vmid=vmid]#update', { vmid: String(item.vmid) })}>
					<look.icon size={20} class="mt-0.5 shrink-0 {look.css}" aria-hidden="true" />
					<span class="min-w-0 flex-1">
						<span class="flex flex-wrap items-baseline justify-between gap-x-3">
							<span class="font-medium wrap-anywhere">{item.title}</span>
							<span class="text-sm text-soft">{look.label}</span>
						</span>
						<span class="block text-sm text-soft wrap-anywhere">{detail(item)}</span>
					</span>
				</a>
				{#if item.state === 'running'}
					<div class="px-5 pb-4 pl-13 sm:px-6 sm:pl-14"><JobSteps job={{ type: 'update', kind: run.kind, step: item.step ?? 'check', state: 'running', error: null }} /></div>
				{/if}
			</li>
		{/each}
	</ul>
</section>
