<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Dot from '@lucide/svelte/icons/circle';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { resolve } from '$app/paths';
	import { getControl } from '#lib/control.svelte.ts';
	import { language, t } from '#lib/i18n/index.ts';
	import { notesFor, parseNotes } from '#lib/release-notes.ts';
	import { sendSelfUpdate } from '#lib/self-update.ts';
	import type { SelfRun, SelfStep, SelfUpdateView } from '#lib/types.ts';
	import CommandBox from './CommandBox.svelte';
	import HelperMark from './HelperMark.svelte';

	let { info, csrf }: { info: SelfUpdateView; csrf: string } = $props();
	const control = getControl();
	const { general, version: words } = t();
	/** Longer than a failed start and the way back take together */
	const PATIENCE_MS = 5 * 60_000;
	const steps = (['download', 'backup', 'restart', 'verify'] as const satisfies SelfStep[]).map((step) => [step, words.steps[step]] as const);

	let dialog = $state<HTMLDialogElement>();
	/** The update this window is following. The data of the page stands still meanwhile. */
	let run = $state<SelfRun | null>(null);
	let away = $state(false);
	let lost = $state(false);
	let message = $state<string | null>(null);
	let starting = $state(false);

	const latest = $derived(info.newer[0]);
	const helper = $derived(info.newer.some((release) => release.helper));
	const active = $derived(run !== null && (run.state === 'waiting' || run.state === 'running'));
	const lastTry = $derived(info.run?.state === 'failed' ? info.run : null);
	const position = $derived(run ? steps.findIndex(([step]) => step === run?.step) : -1);
	/** While the app is away, it cannot tell where it is. But then it is restarting. */
	const now = $derived(away && position < 2 ? 2 : position);
	const back = $derived(run?.step === 'back');

	$effect(() => {
		if (!control.updatingSelf || !dialog || dialog.open) return;
		dialog.showModal();
		// Otherwise the list of changes gets a frame, because it is the first thing that can have the focus.
		dialog.focus();
		// Someone may have started it on another device.
		if (info.run?.state === 'waiting' || info.run?.state === 'running') follow(info.run);
	});

	function follow(first: SelfRun) {
		run = first;
		lost = false;
		control.restarting = true;
	}
	$effect(() => {
		if (!active) return;
		let answered = Date.now();
		let timer: ReturnType<typeof setTimeout>;
		let stopped = false;
		const ask = async () => {
			try {
				const response = await fetch(resolve('/(app)/version'), { signal: AbortSignal.timeout(4_000) });
				if (response.redirected) return location.reload();
				if (!response.ok) throw new Error(String(response.status));
				const next = ((await response.json()) as { run: SelfRun | null }).run;
				answered = Date.now();
				if (!stopped) [away, run] = [false, next ?? run];
			} catch {
				if (stopped) return;
				away = true;
				lost = Date.now() - answered > PATIENCE_MS;
			}
			if (!stopped) timer = setTimeout(ask, 1_000);
		};
		timer = setTimeout(ask, 1_000);
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	});

	async function start() {
		starting = true;
		message = await sendSelfUpdate('start', csrf);
		starting = false;
		if (message === null) follow({ state: 'waiting', step: 'download', to: null, message: null, at: 0 });
	}
	function closed() {
		control.updatingSelf = false;
		control.restarting = false;
		// The scripts of this page still belong to the old version.
		if (run) location.reload();
		message = null;
	}
</script>

<dialog
	bind:this={dialog}
	onclose={closed}
	oncancel={(event) => active && !lost && event.preventDefault()}
	tabindex="-1"
	class="floating m-auto outline-none max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto p-6"
	aria-labelledby="self-update-title"
>
	{#if run?.state === 'done'}
		<div class="flex items-center gap-3">
			<Check size={28} class="shrink-0 text-good" aria-hidden="true" />
			<h2 id="self-update-title" class="text-xl font-semibold">{words.finished(run.to ?? latest?.version ?? '')}</h2>
		</div>
		{#if helper}
			<p class="mt-3 flex gap-2" role="status"><span class="mt-1 flex"><HelperMark /></span>{words.helpersLeft}</p>
			<div class="mt-5 grid grid-cols-2 gap-3">
				<button type="button" class="btn" onclick={() => dialog?.close()}>{general.later}</button>
				<!-- A full page load, because the scripts of this page still belong to the old version -->
				<a class="btn btn-main" href={resolve('/(app)/einstellungen/update-agent')} data-sveltekit-reload>{words.showCommands}</a>
			</div>
		{:else}
			<p class="mt-2 text-soft" role="status">{words.nothingLeft}</p>
			<button type="button" class="btn btn-main mt-5 w-full" onclick={() => dialog?.close()}>{words.next}</button>
		{/if}
	{:else if run?.state === 'failed'}
		<div class="flex items-center gap-3">
			<X size={28} class="shrink-0 text-bad" aria-hidden="true" />
			<h2 id="self-update-title" class="text-xl font-semibold">{words.failed}</h2>
		</div>
		<p class="mt-2 wrap-anywhere text-soft" role="alert">{run.message}</p>
		<button type="button" class="btn mt-5 w-full" onclick={() => dialog?.close()}>{general.close}</button>
	{:else if run}
		<h2 id="self-update-title" class="text-xl font-semibold">{words.updatingTo(run.to ?? latest?.version ?? '')}</h2>
		<p class="mt-1 text-soft" role="status">
			{#if lost}{words.lost} <code>journalctl -u proxmoxmanager -n 50</code>
			{:else if back}{words.goingBack}
			{:else if away}{words.away}
			{:else}{words.keepOpen}{/if}
		</p>
		<ol class="mt-5 grid gap-3">
			{#each steps as [step, label], index (step)}
				{const state = $derived(back ? (index < 2 ? 'done' : 'failed') : index < now ? 'done' : index === now ? 'now' : 'open')}
				<li class="flex items-center gap-3 {state === 'open' ? 'text-soft' : 'font-medium'}" aria-current={state === 'now' ? 'step' : undefined}>
					{#if state === 'done'}<Check size={20} class="shrink-0 text-good" aria-label={words.marks.done} />
					{:else if state === 'now'}<Loader size={20} class="shrink-0 animate-spin text-accent" aria-label={words.marks.now} />
					{:else if state === 'failed'}<X size={20} class="shrink-0 text-bad" aria-label={words.marks.failed} />
					{:else}<Dot size={20} class="shrink-0 opacity-40" aria-hidden="true" />{/if}
					{label}
				</li>
			{/each}
			{#if back}<li class="flex items-center gap-3 font-medium" aria-current="step"><Loader size={20} class="shrink-0 animate-spin text-accent" aria-label={words.marks.now} />{words.stepBack}</li>{/if}
		</ol>
		{#if lost}<button type="button" class="btn mt-5 w-full" onclick={() => dialog?.close()}>{words.reload}</button>{/if}
	{:else if latest}
		<h2 id="self-update-title" class="text-xl font-semibold">ProxmoxManager {latest.version}</h2>
		<p class="mt-1 text-soft">{words.whatsNew(info.version)}</p>
		<!-- Can be scrolled with the keyboard too -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 grid max-h-[45dvh] gap-5 overflow-y-auto rounded-xl bg-sunken px-4 py-3" role="region" aria-label={words.changes} tabindex="0">
			{#each info.newer as release (release.version)}
				<div>
					{#if info.newer.length > 1 || release.helper}
						<h3 class="flex flex-wrap items-center gap-x-2 font-semibold">
							{release.version}
							{#if release.helper}<span class="flex items-center gap-1.5 text-sm font-medium text-notice"><HelperMark />{words.newHelper}</span>{/if}
						</h3>
					{/if}
					{#each parseNotes(notesFor(release.notes, language())) as { kind, parts }, index (index)}
						<p class={kind === 'title' ? 'mt-2 text-sm font-medium text-soft first:mt-0' : kind === 'item' ? 'relative mt-1 pl-4 before:absolute before:left-0 before:text-soft before:content-["•"]' : 'mt-1'}>
							{#each parts as { text, style }, at (at)}{#if style === 'bold'}<strong class="font-medium">{text}</strong>{:else if style === 'code'}<code>{text}</code>{:else}{text}{/if}{/each}
						</p>
					{:else}<p class="text-soft">{words.noNotes}</p>{/each}
				</div>
			{/each}
		</div>
		{#if helper}
			<p class="mt-4 flex gap-2 text-sm"><span class="mt-0.5 flex"><HelperMark /></span><span><strong class="font-medium">{words.afterwards.title}</strong> {words.afterwards.text}</span></p>
		{/if}
		{#if lastTry}
			<p class="mt-4 flex gap-2 text-sm wrap-anywhere"><Warn size={18} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />{words.lastTry(lastTry.message ?? '')}</p>
		{/if}
		{#if info.canStart}
			<p class="mt-4 text-sm text-soft">{words.about}</p>
			<p class="min-h-6 text-sm text-bad" role="alert">{message}</p>
			<div class="mt-1 grid grid-cols-2 gap-3">
				<button type="button" class="btn" onclick={() => dialog?.close()}>{general.close}</button>
				<button type="button" class="btn btn-main" disabled={starting} onclick={start}>{starting ? words.starting : words.start}</button>
			</div>
		{:else}
			<p class="mt-4 text-soft">{words.byHand}</p>
			<CommandBox command="update" label={words.command} />
			<button type="button" class="btn mt-4 w-full" onclick={() => dialog?.close()}>{general.close}</button>
		{/if}
	{:else}
		<h2 id="self-update-title" class="text-xl font-semibold">{words.current}</h2>
		<button type="button" class="btn mt-5 w-full" onclick={() => dialog?.close()}>{general.close}</button>
	{/if}
</dialog>
