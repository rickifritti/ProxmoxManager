<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { getControl } from '#lib/control.svelte.ts';
	import { formatMoment } from '#lib/format.ts';
	import { t } from '#lib/i18n/index.ts';
	import { sendSelfUpdate } from '#lib/self-update.ts';
	import type { SelfUpdateView } from '#lib/types.ts';

	let { info, csrf }: { info: SelfUpdateView; csrf: string } = $props();
	const control = getControl();
	const text = t().version;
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
		<p class="font-medium">{text.version(info.version)}</p>
		<p class="text-sm text-soft" role="status">
			{#if message}<span class="text-bad">{message}</span>
			{:else if latest}{text.available(latest.version)}
			{:else if info.checkedAt}{text.checked(formatMoment(info.checkedAt))}
			{:else}{text.unchecked}{/if}
		</p>
	</div>
	<div class="flex flex-wrap gap-2">
		<button type="button" class="btn" disabled={checking} onclick={check}>{checking ? t().general.checking : text.check}</button>
		{#if latest}<button type="button" class="btn btn-main" onclick={() => (control.updatingSelf = true)}>{text.show}</button>{/if}
	</div>
</div>
