<script lang="ts">
	import Unplug from '@lucide/svelte/icons/unplug';
	import { refreshAll } from '$app/navigation';
	import type { Problem } from '#lib/types.ts';

	let { problem, large = false }: { problem: Problem; large?: boolean } = $props();
	let busy = $state(false);

	async function retry() {
		busy = true;
		await refreshAll();
		busy = false;
	}
</script>

<div class={large ? 'card p-6 sm:p-8' : ''} role={large ? 'alert' : undefined}>
	{#if large}
		<div class="mb-4 inline-flex rounded-2xl bg-bad-bg p-3 text-bad"><Unplug size={28} /></div>
		<h1 class="text-3xl font-semibold tracking-tight">{problem.title}</h1>
	{:else}
		<p class="font-medium">{problem.title}</p>
	{/if}
	<p class="mt-1 text-soft">{problem.hint}</p>
	<button class="btn mt-4" onclick={retry} disabled={busy}>
		{busy ? 'Wird geprüft …' : 'Erneut versuchen'}
	</button>
	<details class="mt-3 text-sm text-soft">
		<summary class="py-1">Originalmeldung</summary>
		<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{problem.detail}</p>
	</details>
</div>
