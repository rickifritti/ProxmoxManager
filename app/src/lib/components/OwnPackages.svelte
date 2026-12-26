<script lang="ts">
	import { formatMoment } from '#lib/format.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { OsInfo } from '#lib/types.ts';
	import { osText } from '#lib/updates.ts';
	import CommandBox from './CommandBox.svelte';

	/** The packages of the container that the app itself runs in. It only shows them. */
	let { os }: { os: OsInfo } = $props();
	const text = t().updates;
</script>

<p class="font-medium">{os.state === 'available' ? text.panel.systemAvailable : os.state === 'current' ? text.panel.systemCurrent(os.name) : os.state === 'checking' ? text.panel.systemChecking : text.panel.systemUnknown}</p>
{#if os.state === 'available'}
	<p class="text-soft">{osText(os)}</p>
	<p class="mt-3">{text.own.openConsole}</p>
	<CommandBox command="apt update && apt upgrade" label={text.own.command} />
{:else if os.state === 'current'}
	<p class="text-soft">{text.checkedAt(os.name, formatMoment(os.checkedAt))}</p>
{:else if os.state === 'unknown'}
	<p class="text-soft">{os.reason}</p>
{/if}
