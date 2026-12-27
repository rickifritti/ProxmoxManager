<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { resolve } from '$app/paths';
	import { formatMoment } from '#lib/format.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { OsInfo, SecurityInfo, Service } from '#lib/types.ts';
	import { osText } from '#lib/updates.ts';
	import CommandBox from './CommandBox.svelte';
	import SecurityDetails from './SecurityDetails.svelte';
	import ServiceMark from './ServiceMark.svelte';

	/** The container that the app itself runs in, next to the ones it can update */
	let { service, os, security }: { service: Service; os: OsInfo; /** null: not asked for, or nothing waits */ security: SecurityInfo | null } = $props();
	const text = t().updates;
</script>

<section class="mt-8" aria-labelledby="own">
	<h2 id="own" class="section-title">ProxmoxManager</h2>
	<p class="mt-0.5 mb-3 text-sm text-soft">{text.own.text}</p>
	<div class="card px-4 py-2 sm:px-5">
		<div class="flex min-h-10 items-center gap-3">
			<ServiceMark icon={service.icon} logo={service.logo} size={22} />
			<div class="min-w-0 flex-1">
				<div class="flex flex-wrap items-baseline justify-between gap-x-3">
					<p class="font-medium wrap-anywhere"><a href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(service.vmid) })}>{service.title}</a> <span class="text-sm font-normal text-soft">{service.vmid}</span></p>
					{#if os.state === 'available'}<p class="text-sm font-medium text-notice">{text.hosts.byHand}</p>{/if}
				</div>
				<p class="text-sm text-soft wrap-anywhere">{os.state === 'available' ? osText(os) : os.state === 'current' ? text.checkedAt(os.name, formatMoment(os.checkedAt)) : os.state === 'unknown' ? os.reason : text.searching}</p>
			</div>
			{#if os.state === 'current'}<Check size={18} class="shrink-0 text-good" aria-label={text.hosts.current} />{/if}
		</div>
		{#if security}<SecurityDetails info={security} title={service.title} />{/if}
	</div>
	{#if os.state === 'available'}
		<details class="card group mt-2">
			<summary class="flex min-h-14 items-center justify-between gap-3 px-4 sm:px-5">
				<span class="font-medium">{text.own.howTo}</span>
				<ChevronDown size={20} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<div class="border-t border-line p-4 sm:px-5">
				{text.own.openConsole}
				<CommandBox command="apt update && apt upgrade" label={text.own.command} />
			</div>
		</details>
	{/if}
</section>
