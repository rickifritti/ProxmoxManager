<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { resolve } from '$app/paths';
	import { formatMoment, formatPercent, share } from '#lib/format.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import PowerIcon from '#lib/components/PowerIcon.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import SelfUpdateBanner from '#lib/components/SelfUpdateBanner.svelte';
	import ServiceCard from '#lib/components/ServiceCard.svelte';
	import StatusPill from '#lib/components/StatusPill.svelte';
	import type { AttentionItem, Service } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const control = getControl();
	const home = $derived(data.home.ok ? data.home.value : null);
	const running = $derived(home?.services.filter((s) => s.status === 'running').length ?? 0);
	const off = $derived(home?.services.filter((s) => s.tone === 'off' && !s.busy).length ?? 0);
	const updates = $derived(home?.services.filter((s) => s.update?.state === 'available').length ?? 0);
	const favorites = $derived(home?.services.filter((s) => s.favorite) ?? []);
	const others = $derived(home?.services.filter((s) => !s.favorite) ?? []);
	/** Off on purpose. A service that should run has the tone "bad" and is never folded away. */
	const isOff = (s: Service) => s.tone === 'off' && !s.busy && !s.updating && !control.pending[s.vmid];
	const shown = $derived(others.filter((s) => !isOff(s)));
	const hidden = $derived(others.filter(isOff));
	const serviceOf = ({ target }: AttentionItem) =>
		target.kind === 'service' ? home?.services.find((s) => s.vmid === target.vmid) : undefined;
	const hrefOf = ({ target }: AttentionItem) =>
		target.kind === 'service'
			? resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(target.vmid) })
			: target.kind === 'storage'
				? resolve('/(app)/speicher')
				: target.kind === 'backups'
					? resolve('/(app)/backups')
					: target.kind === 'schedules'
						? resolve('/(app)/zeitplaene')
						: null;
</script>

<svelte:head><title>{home ? home.headline : 'Keine Verbindung'} · ProxmoxManager</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
	{#if data.selfUpdate}<SelfUpdateBanner info={data.selfUpdate} csrf={data.csrf} />{/if}
{:else if home}
	<section class="flex items-center gap-4">
		{#if home.items.some((item) => item.tone === 'bad')}
			<X size={40} class="shrink-0 text-bad" aria-hidden="true" />
		{:else if home.items.length > 0}
			<Warn size={40} class="shrink-0 text-warn" aria-hidden="true" />
		{:else if home.services.length > 0}
			<Check size={40} class="shrink-0 text-good" aria-hidden="true" />
		{:else}
			<Help size={40} class="shrink-0 text-soft" aria-hidden="true" />
		{/if}
		<div>
			<h1 class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{home.headline}</h1>
			<p class="text-soft">
				{#if home.services.length > 0}
					{running} von {home.services.length} Diensten laufen{off > 0 ? `, ${off} aus` : ''}{#if updates > 0}<span class="mx-1.5 max-sm:hidden" aria-hidden="true">·</span><a class="block w-fit underline sm:inline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/updates')}>{updates} {updates === 1 ? 'Update' : 'Updates'} verfügbar</a>{/if}
				{:else}
					Es gibt keine Dienste, oder dem API-Token fehlt das Recht VM.Audit.
				{/if}
			</p>
		</div>
	</section>

	{#if data.selfUpdate}<SelfUpdateBanner info={data.selfUpdate} csrf={data.csrf} />{/if}

	{#if home.oldHelpers.length > 0}
		<a class="card mt-6 block px-5 py-3.5 hover:bg-sunken/50" href={resolve('/(app)/einstellungen/update-helfer')}>
			<span class="block font-medium">Update-Helfer aktualisieren: {home.oldHelpers.join(', ')}</span>
			<span class="block text-sm text-soft">Befehl zum Kopieren ansehen</span>
		</a>
	{/if}

	{#if home.scheduled}
		<a class="card mt-6 block px-5 py-3.5 hover:bg-sunken/50" href={home.scheduled.kind === 'os' ? resolve('/(app)/updates?art=os') : resolve('/(app)/updates')}>
			<span class="block font-medium">Geplante {home.scheduled.kind === 'os' ? 'OS-Updates' : 'Updates'}: {home.scheduled.text}</span>
			<span class="block text-sm text-soft">{formatMoment(home.scheduled.at)} · Ansehen und ausblenden</span>
		</a>
	{/if}

	{#if home.items.length > 0}
		<ul class="card mt-6 divide-y divide-line overflow-hidden" aria-label="Braucht dich">
			{#each home.items as item (item.id)}
				{const href = $derived(hrefOf(item))}
				{const service = $derived(serviceOf(item))}
				<li class="relative flex flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:flex-nowrap sm:gap-x-4 sm:px-5 {href ? 'hover:bg-sunken/50' : ''}">
					<div class={item.tone === 'bad' ? 'text-bad' : 'text-warn'}>
						{#if item.tone === 'bad'}<X size={22} aria-label="Kaputt" />{:else}<Warn size={22} aria-label="Achtung" />{/if}
					</div>
					<div class="min-w-0 flex-1">
						<h2 class="font-semibold">
							{#if href}
								<!-- The link covers the whole row. The button lies above it. -->
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved in hrefOf -->
								<a class="after:absolute after:inset-0" {href}>{item.title}</a>
							{:else}{item.title}{/if}
						</h2>
						<p class="text-sm text-soft sm:text-base">{item.text}</p>
					</div>
					{#if service?.actions.includes('start')}
						<button class="btn btn-main relative order-last w-full sm:order-none sm:w-auto" disabled={Boolean(control.pending[service.vmid])} aria-label="{service.title} starten" onclick={() => control.run(service, 'start')}>
							<PowerIcon action="start" />Starten
						</button>
					{/if}
					{#if href}<ChevronRight size={20} class="shrink-0 text-soft" aria-hidden="true" />{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if favorites.length > 0}
		<section class="mt-10">
			<h2 class="section-title mb-3">Favoriten</h2>
			{@render cards(favorites)}
		</section>
	{/if}
	{#if others.length > 0}
		<section class="mt-10">
			<h2 class="section-title mb-3">Weitere Dienste</h2>
			{#if shown.length > 0}{@render cards(shown)}{/if}
			{#if hidden.length > 0}
				<details class="group {shown.length > 0 ? 'mt-3' : ''}">
					<summary class="card flex min-h-14 list-none items-center justify-between gap-3 px-4 sm:px-5 [&::-webkit-details-marker]:hidden">
						<span class="font-medium">Ausgeschaltet <span class="font-normal text-soft">({hidden.length})</span></span>
						<ChevronDown size={20} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
					</summary>
					<div class="mt-3">{@render cards(hidden)}</div>
				</details>
			{/if}
		</section>
	{/if}

	<section class="mt-10">
		<h2 class="section-title mb-3">Hosts</h2>
		<ul class="card divide-y divide-line overflow-hidden sm:flex sm:divide-x sm:divide-y-0">
			{#each home.overview.nodes as node (node.name)}
				<li class="min-w-0 flex-1 ">
					<a class="flex min-h-16 items-center justify-between gap-3 px-5 py-3.5 hover:bg-sunken/50" href={resolve('/(app)/host/[node=node]', { node: node.name })}>
						<span class="min-w-0">
							<span class="block truncate font-medium">{node.name}</span>
							{#if node.online}
								<span class="block text-sm text-soft">CPU {formatPercent(node.cpu)} · RAM {formatPercent(share(node.mem, node.maxMem))}</span>
							{/if}
						</span>
						<StatusPill tone={node.online ? 'good' : 'bad'} label={node.online ? 'Online' : 'Offline'} quiet />
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#snippet cards(services: Service[])}
	<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
		{#each services as service (service.vmid)}
			<ServiceCard {service} tech={data.tech} csrf={data.csrf} />
		{/each}
	</div>
{/snippet}
