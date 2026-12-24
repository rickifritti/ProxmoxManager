<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { getControl } from '#lib/control.svelte.ts';
	import { formatMoment } from '#lib/format.ts';
	import { sendSelfUpdate } from '#lib/self-update.ts';
	import type { SelfUpdateView } from '#lib/types.ts';

	let { info, csrf }: { info: SelfUpdateView; csrf: string } = $props();
	const control = getControl();
	const latest = $derived(info.newer[0]);
	let checking = $state(false);
	let message = $state<string | null>(null);

	async function check() {
		checking = true;
		message = await sendSelfUpdate('check', csrf);
		await refreshAll();
		checking = false;
	}
</script>

<div class="card flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-3 sm:px-6">
	<div class="min-w-0">
		<p class="font-medium">Version {info.version}</p>
		<p class="text-sm text-soft" role="status">
			{#if message}<span class="text-bad">{message}</span>
			{:else if latest}{latest.version} ist da
			{:else if info.checkedAt}Aktuell, geprüft {formatMoment(info.checkedAt)}
			{:else}Noch nicht geprüft{/if}
		</p>
	</div>
	<div class="flex flex-wrap gap-2">
		<button type="button" class="btn" disabled={checking} onclick={check}>{checking ? 'Wird geprüft …' : 'Jetzt prüfen'}</button>
		{#if latest}<button type="button" class="btn btn-main" onclick={() => (control.updatingSelf = true)}>Update ansehen</button>{/if}
	</div>
</div>
