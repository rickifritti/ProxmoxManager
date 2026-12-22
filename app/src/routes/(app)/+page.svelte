<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { resolve } from '$app/paths';
	import { formatPercent, share } from '#lib/format.ts';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceCard from '#lib/components/ServiceCard.svelte';
	import StatusPill from '#lib/components/StatusPill.svelte';
	import type { AttentionItem } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const home = $derived(data.home.ok ? data.home.value : null);
	const running = $derived(home?.services.filter((s) => s.status === 'running').length ?? 0);
	const off = $derived(home?.services.filter((s) => s.tone === 'off').length ?? 0);
	const groups = $derived(
		home
			? [
					{ title: 'Favoriten', services: home.services.filter((s) => s.favorite) },
					{ title: 'Weitere Dienste', services: home.services.filter((s) => !s.favorite) }
				].filter((group) => group.services.length > 0)
			: []
	);
	const targetOf = (item: AttentionItem) =>
		item.target.kind === 'service'
			? { href: resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(item.target.vmid) }), label: 'Ansehen' }
			: item.target.kind === 'storage'
				? { href: resolve('/(app)/speicher'), label: 'Speicher ansehen' }
				: null;
</script>

<svelte:head><title>{home ? home.headline : 'Keine Verbindung'} · Heimnetz</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
{:else if home}
	<section class="flex items-center gap-4 sm:gap-5">
		{#if home.items.some((item) => item.tone === 'bad')}
			<div class="rounded-3xl bg-bad-bg p-4 text-bad"><X size={36} aria-hidden="true" /></div>
		{:else if home.items.length > 0}
			<div class="rounded-3xl bg-warn-bg p-4 text-warn"><Warn size={36} aria-hidden="true" /></div>
		{:else if home.services.length > 0}
			<div class="rounded-3xl bg-good-bg p-4 text-good"><Check size={36} aria-hidden="true" /></div>
		{:else}
			<div class="rounded-3xl bg-sunken p-4 text-soft"><Help size={36} aria-hidden="true" /></div>
		{/if}
		<div>
			<h1 class="text-3xl font-semibold tracking-tight text-balance sm:text-5xl">{home.headline}</h1>
			<p class="mt-1 text-soft">
				{#if home.services.length > 0}
					{running} von {home.services.length} Diensten laufen{off > 0 ? `, ${off} aus` : ''}
				{:else}
					Es gibt keine Dienste, oder dem API-Token fehlt das Recht VM.Audit.
				{/if}
			</p>
		</div>
	</section>

	{#if home.items.length > 0}
		<ul class="mt-6 grid gap-3" aria-label="Braucht dich">
			{#each home.items as item (item.id)}
				{const target = $derived(targetOf(item))}
				<li class="card flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:px-5">
					<div class={item.tone === 'bad' ? 'text-bad' : 'text-warn'}>
						{#if item.tone === 'bad'}<X size={24} aria-label="Kaputt" />{:else}<Warn size={24} aria-label="Achtung" />{/if}
					</div>
					<div class="min-w-0 flex-1 basis-52">
						<h2 class="font-semibold">{item.title}</h2>
						<p class="text-soft">{item.text}</p>
					</div>
					{#if target}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in targetOf -->
						<a class="btn w-full sm:w-auto" href={target.href} aria-label="{item.title}: {target.label}">
							{target.label}<ChevronRight size={18} aria-hidden="true" />
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#each groups as group (group.title)}
		<section class="mt-10">
			<h2 class="section-title mb-3">{group.title}</h2>
			<div class="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
				{#each group.services as service (service.vmid)}
					<ServiceCard {service} tech={data.tech} csrf={data.csrf} />
				{/each}
			</div>
		</section>
	{/each}

	<section class="mt-10">
		<h2 class="section-title mb-3">Hosts</h2>
		<div class="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
			{#each home.overview.nodes as node (node.name)}
				<div class="card p-5">
					<div class="flex items-center justify-between gap-3">
						<h3 class="truncate font-semibold">{node.name}</h3>
						<StatusPill tone={node.online ? 'good' : 'bad'} label={node.online ? 'Online' : 'Offline'} />
					</div>
					{#if data.tech && node.online}
						<p class="mt-3 text-sm text-soft">
							CPU {formatPercent(node.cpu)} von {node.cores ?? '?'} Kernen · RAM {formatPercent(share(node.mem, node.maxMem))}
						</p>
					{/if}
				</div>
			{/each}
		</div>
	</section>
{/if}
