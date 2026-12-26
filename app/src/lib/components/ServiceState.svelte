<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import type { Service } from '#lib/types.ts';
	import StatusPill from './StatusPill.svelte';

	let { service, quiet = false }: { service: Service; quiet?: boolean } = $props();
	const control = getControl();
	const pending = $derived(control.pending[service.vmid]);
</script>

{#if pending}
	<StatusPill tone="off" label="{t().services.power[pending].busy} …" busy />
{:else}
	<StatusPill tone={service.tone} label={service.stateLabel} busy={service.busy !== null || service.updating !== null} {quiet} />
{/if}
