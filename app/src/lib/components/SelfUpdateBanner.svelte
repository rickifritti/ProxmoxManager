<script lang="ts">
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import { refreshAll } from '$app/navigation';
	import HelperMark from './HelperMark.svelte';
	import { getControl } from '#lib/control.svelte.ts';
	import { sendSelfUpdate } from '#lib/self-update.ts';
	import type { SelfUpdateView } from '#lib/types.ts';

	let { info, csrf }: { info: SelfUpdateView; csrf: string } = $props();
	const control = getControl();
	const latest = $derived(info.newer[0]);
	let message = $state<string | null>(null);

	async function later() {
		message = await sendSelfUpdate('later', csrf);
		await refreshAll();
	}
</script>

{#if latest && !info.later}
	<section class="card mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5" aria-label="Neue Version">
		<Update size={22} class="shrink-0 text-accent" aria-hidden="true" />
		<div class="min-w-0 flex-1">
			<p class="font-medium">ProxmoxManager {latest.version} ist da</p>
			<p class="text-sm text-soft">Du hast {info.version}.</p>
			{#if info.newer.some(({ helper }) => helper)}
				<p class="mt-1 flex items-center gap-1.5 text-sm"><HelperMark />Danach auch die Update-Helfer aktualisieren</p>
			{/if}
			{#if message}<p class="text-sm text-bad" role="alert">{message}</p>{/if}
		</div>
		<div class="flex gap-2 max-sm:w-full">
			<button type="button" class="btn" onclick={later}>Später</button>
			<button type="button" class="btn btn-main max-sm:flex-1" onclick={() => (control.updatingSelf = true)}>Update durchführen</button>
		</div>
	</section>
{/if}
