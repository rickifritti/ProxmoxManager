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
	import { t } from '#lib/i18n/index.ts';
	import { formatShortDate, formatSpan } from '#lib/format.ts';
	import type { BulkItem, BulkRun } from '#lib/types.ts';
	import JobSteps from './JobSteps.svelte';
	import LightLine from './LightLine.svelte';
	import { osResult, resultText, runShare } from '#lib/updates.ts';

	let { run, csrf }: { run: BulkRun; csrf: string } = $props();
	const text = t().updates.run;

	const active = $derived(run.endedAt === null);
	const finished = $derived(run.items.filter((item) => item.state !== 'waiting' && item.state !== 'running').length);
	const share = $derived(Math.round(runShare(run) * 100));
	const allGood = $derived(run.items.every((item) => item.state === 'done'));

	const looks = {
		waiting: { icon: Clock, css: 'text-soft' },
		running: { icon: Loader, css: 'animate-spin' },
		done: { icon: Check, css: 'text-good' },
		needs_input: { icon: Warn, css: 'text-warn' },
		rolled_back: { icon: Undo, css: 'text-warn' },
		failed: { icon: X, css: 'text-bad' },
		interrupted: { icon: Warn, css: 'text-warn' },
		skipped: { icon: Skip, css: 'text-soft' }
	};
	function detail(item: BulkItem): string {
		if (item.problem) return item.problem.title === text.states[item.state] ? item.problem.hint : `${item.problem.title}. ${item.problem.hint}`;
		if (item.state === 'done' && run.kind === 'os') return osResult(item);
		if (item.state === 'done') {
			const result = item.change ? text.changed(item.change.from, item.change.to) : text.sameVersion;
			return item.rebootRequired ? `${result}. ${text.wantsRestart}` : result;
		}
		return t().updates.backups[item.backup].summary;
	}
</script>

<section class="card {active ? 'lit mt-5' : 'mt-3 overflow-hidden'}" style:--glow="var(--warn-fill)" aria-label={active ? text.active : text.last}>
	<div class="flex flex-wrap items-start gap-x-4 gap-y-3 p-5 sm:p-6">
		<div class="min-w-0 flex-1 basis-44" aria-live="polite">
			<h2 class="text-xl font-semibold">{text.title[run.kind](active ? text.done(finished, run.items.length) : resultText(run.items))}</h2>
			<p class="mt-0.5 text-soft">
				{#if !active}
					{run.schedule ? `${text.bySchedule}, ` : ''}{formatShortDate(run.startedAt)} · {formatSpan(run.endedAt! - run.startedAt)}{allGood ? '' : ` · ${text.details}`}
				{:else if run.cancelled}
					{text.cancelled}
				{:else if run.note}
					{run.note}
				{:else}
					{text.oneByOne}
				{/if}
			</p>
		</div>
		{#if !active || !run.cancelled}
			<form method="POST" action="?{page.url.searchParams.get('art') === 'os' ? 'art=os&' : ''}/{active ? 'cancel' : 'dismiss'}" {@attach fromAction(enhance)}>
				<input type="hidden" name="csrf" value={csrf} />
				<button class="btn">{active ? t().general.cancel : text.dismiss}</button>
			</form>
		{/if}
	</div>
	{#if active}
		<div class="px-5 pb-5 sm:px-6 sm:pb-6">
			<div role="progressbar" aria-label={text.progress} aria-valuemin="0" aria-valuemax="100" aria-valuenow={share}>
				<LightLine value={share / 100} color="var(--warn-fill)" />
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
							<span class="text-sm text-soft">{text.states[item.state]}</span>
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
