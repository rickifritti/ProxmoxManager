<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Star from '@lucide/svelte/icons/star';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { formatPercent, guestKind, share } from '#lib/format.ts';
	import type { Service } from '#lib/types.ts';
	import ServiceIcon from './ServiceIcon.svelte';
	import StatusPill from './StatusPill.svelte';

	let { service, tech, csrf }: { service: Service; tech: boolean; csrf: string } = $props();
</script>

<article class="card relative flex flex-col gap-4 p-5 hover:border-soft">
	<div class="flex items-start gap-3">
		<div class="rounded-2xl bg-sunken p-3"><ServiceIcon name={service.icon} /></div>
		<div class="min-w-0 flex-1">
			<h3 class="truncate text-lg font-semibold">
				<!-- The link covers the whole card. The buttons lie above it. -->
				<a
					class="after:absolute after:inset-0 after:rounded-[1.25rem]"
					href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(service.vmid) })}>{service.title}</a
				>
			</h3>
			<p class="truncate text-sm text-soft">
				{guestKind(service.type)}
				{service.vmid} · {service.node}
			</p>
		</div>
		<form method="POST" action="/?/favorite" class="relative -mt-1 -mr-2" {@attach fromAction(enhance)}>
			<input type="hidden" name="csrf" value={csrf} />
			<input type="hidden" name="vmid" value={service.vmid} />
			<input type="hidden" name="favorite" value={service.favorite ? '0' : '1'} />
			<button
				class="grid size-11 place-items-center rounded-xl text-soft hover:bg-sunken"
				aria-pressed={service.favorite}
				aria-label="{service.title} als Favorit"
			>
				<Star size={20} fill={service.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
			</button>
		</form>
	</div>

	{#if tech}
		<dl class="grid grid-cols-3 gap-2 text-sm">
			{#each [['CPU', service.cpu], ['RAM', share(service.mem, service.maxMem)], ['Platte', share(service.disk, service.maxDisk)]] as const as [label, value] (label)}
				<div>
					<dt class="text-soft">{label}</dt>
					<dd class="font-medium tabular-nums">{value === null ? '–' : formatPercent(value)}</dd>
				</div>
			{/each}
		</dl>
	{/if}

	<div class="mt-auto flex min-h-11 items-center justify-between gap-2">
		<StatusPill tone={service.tone} label={service.stateLabel} />
		{#if service.link}
			<!-- eslint-disable svelte/no-navigation-without-resolve -- external address -->
			<a
				class="btn relative"
				href={service.link}
				target="_blank"
				rel="noopener noreferrer"
				aria-label="{service.title} öffnen"
			>
				Öffnen <ExternalLink size={16} aria-hidden="true" />
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/if}
	</div>
</article>
