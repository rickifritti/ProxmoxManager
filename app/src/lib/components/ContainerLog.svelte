<script lang="ts">
	import Refresh from '@lucide/svelte/icons/refresh-cw';
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import type { Problem, Result } from '#lib/types.ts';

	let { vmid, running }: { vmid: number; running: boolean } = $props();

	let text = $state<string | null>(null);
	let problem = $state<Problem | null>(null);
	let loading = $state(false);
	let box = $state<HTMLPreElement>();

	async function load(signal?: AbortSignal) {
		loading = true;
		try {
			const response = await fetch(resolve('/(app)/dienst/[vmid=vmid]/log', { vmid: String(vmid) }), { signal: signal ?? null });
			const log = (await response.json()) as Result<string>;
			problem = log.ok ? null : log.problem;
			if (log.ok) text = log.value;
		} catch (error) {
			if (signal?.aborted) return;
			problem = { title: 'Das Log lässt sich nicht laden', hint: 'Prüfe die Verbindung und versuche es noch einmal.', detail: String(error) };
		}
		loading = false;
		await tick();
		// The newest lines are at the end.
		box?.scrollTo({ top: box.scrollHeight });
	}

	// Loaded after the page, so that a slow container does not hold it up.
	$effect(() => {
		if (!running) return;
		const abort = new AbortController();
		void load(abort.signal);
		return () => abort.abort();
	});
</script>

<section class="card mt-4 p-5 sm:p-6" id="log">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="section-title">Letzte Logs</h2>
		{#if running}
			<button class="btn" disabled={loading} onclick={() => load()}>
				<Refresh size={18} class={loading ? 'animate-spin' : ''} aria-hidden="true" />Aktualisieren
			</button>
		{/if}
	</div>
	{#if !running}
		<p class="mt-3 text-soft">Das Log ist nur lesbar, solange der Dienst läuft.</p>
	{:else if problem}
		<p class="mt-3 font-medium">{problem.title}</p>
		<p class="mt-0.5 text-soft">{problem.hint}</p>
		<details class="mt-3 text-sm text-soft">
			<summary class="py-1">Originalmeldung</summary>
			<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{problem.detail}</p>
		</details>
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<!-- It scrolls, so the keyboard has to reach it. -->
		<pre bind:this={box} tabindex="0" role="region" aria-label="Logs des Containers" class="mt-3 max-h-80 overflow-auto rounded-xl bg-sunken p-4 text-sm wrap-anywhere whitespace-pre-wrap">{text ?? 'Log wird geladen …'}{text === '' ? 'Das Log ist leer.' : ''}</pre>
		<p class="mt-2 text-sm text-soft">Höchstens 200 Zeilen, die neuesten stehen unten.</p>
	{/if}
</section>
