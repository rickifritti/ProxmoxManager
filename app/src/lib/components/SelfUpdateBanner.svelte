<script lang="ts">
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import { refreshAll } from '$app/navigation';
	import { t } from '#lib/i18n/index.ts';
	import HelperMark from './HelperMark.svelte';
	import { getControl } from '#lib/control.svelte.ts';
	import { sendSelfUpdate } from '#lib/self-update.ts';
	import type { SelfUpdateView } from '#lib/types.ts';

	let { info, csrf }: { info: SelfUpdateView; csrf: string } = $props();
	const control = getControl();
	const text = t().overview.newVersion;
	const latest = $derived(info.newer[0]);
	let message = $state<string | null>(null);

	async function later() {
		message = await sendSelfUpdate('later', csrf);
		await refreshAll();
	}
</script>

{#if latest && !info.later}
	<section class="card mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5" aria-label={text.label}>
		<Update size={22} class="shrink-0 text-accent" aria-hidden="true" />
		<div class="min-w-0 flex-1">
			<p class="font-medium">{text.title(latest.version)}</p>
			<p class="text-sm text-soft">{text.current(info.version)}</p>
			{#if info.newer.some(({ helper }) => helper)}
				<p class="mt-1 flex items-center gap-1.5 text-sm"><HelperMark />{text.helpers}</p>
			{/if}
			{#if message}<p class="text-sm text-bad" role="alert">{message}</p>{/if}
		</div>
		<div class="flex gap-2 max-sm:w-full">
			<button type="button" class="btn" onclick={later}>{t().general.later}</button>
			<button type="button" class="btn btn-main max-sm:flex-1" onclick={() => (control.updatingSelf = true)}>{text.start}</button>
		</div>
	</section>
{/if}
