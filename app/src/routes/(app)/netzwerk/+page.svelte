<script lang="ts">
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import { resolve } from '$app/paths';
	import { listed, t } from '#lib/i18n/index.ts';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import { matchesMac, matchesNetwork } from '#lib/network.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = t().network;
	let query = $state('');

	const plan = $derived(data.plan);
	const services = $derived(new Set(plan?.groups.flatMap((group) => group.rows.map((row) => row.vmid))).size);
	const groups = $derived(
		(plan?.groups ?? [])
			.map((group) => ({ ...group, found: group.rows.filter((row) => matchesNetwork(row, query)) }))
			.filter((group) => group.found.length > 0)
	);
	const about = ({ subnets, gateways, rows }: { subnets: string[]; gateways: string[]; rows: { vmid: number }[] }) =>
		[
			...subnets,
			...(gateways.length > 0 ? [text.gateway(gateways.join(', '))] : []),
			t().general.services(new Set(rows.map((row) => row.vmid)).size)
		].join(' · ');
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>

{#snippet badge(label: string)}
	<span class="inline-flex items-center gap-1 rounded-lg bg-warn-bg px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-warn"><Warn size={13} aria-hidden="true" />{label}</span>
{/snippet}

{#if data.problem}
	<ProblemCard problem={data.problem} large />
{:else if plan}
	<div>
		<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>
		<p class="mt-1 text-soft">{text.summary(t().general.services(services), plan.groups.length, plan.hosts.length)}</p>
		<input class="field mt-5" type="search" bind:value={query} placeholder={text.search} aria-label={text.search} autocomplete="off" autocapitalize="none" spellcheck="false" />

		{#if plan.doubles.length > 0}
			<ul class="card mt-5 divide-y divide-line" aria-label={text.notices}>
				{#each plan.doubles as { ip, owners } (`${ip} ${owners.join()}`)}
					<li class="px-5 py-4">
						<p class="flex gap-2 font-medium"><Warn size={20} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" /><span class="wrap-anywhere">{text.double.title(ip)}</span></p>
						<p class="mt-0.5 text-sm text-soft wrap-anywhere">{text.double.text(listed(owners))}</p>
					</li>
				{/each}
			</ul>
		{/if}
		{#if plan.unreadable.length > 0}
			<p class="mt-5">{text.unreadable(listed(plan.unreadable))}</p>
		{/if}

		{#each groups as group (group.key)}
			<section class="card mt-5 overflow-hidden" aria-label={group.title}>
				<div class="px-5 py-4">
					<h2 class="text-xl font-semibold">{group.title}</h2>
					<p class="text-sm text-soft wrap-anywhere">{about(group)}</p>
				</div>
				<ul class="divide-y divide-line border-t border-line">
					{#each group.found as row (row.key)}
						<li>
							<a class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-5 py-3 hover:bg-sunken/50 sm:grid-cols-[1.5fr_1.4fr_4rem_1fr]" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(row.vmid) })}>
								<span class="min-w-0 wrap-anywhere">
									<span class="font-medium">{row.title}</span> <span class="text-sm text-soft">{row.vmid}{row.port ? ` · ${row.port}` : ''}</span>
									{#if !row.running}<span class="ml-1 rounded-md bg-sunken px-1.5 py-0.5 text-xs text-soft">{text.off}</span>{/if}
								</span>
								<span class="order-3 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:order-none">
									<span class="wrap-anywhere {row.ip ? 'tabular-nums' : 'text-soft'}">{row.ip ?? row.noIp}</span>
									{#if row.double}{@render badge(text.double.badge)}{/if}
									{#if !row.connected}{@render badge(text.disconnected)}{/if}
								</span>
								<span class="text-right text-sm text-soft sm:text-left">{row.how}</span>
								<span class="order-4 text-right text-sm text-soft wrap-anywhere">{row.node}{row.bridge ? ` · ${row.bridge}` : ''}</span>
								{#if row.mac && matchesMac(row, query)}<span class="order-5 col-span-full font-mono text-sm text-soft">{row.mac}</span>{/if}
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<p class="mt-6 text-soft" role="status">{query ? text.notFound : text.empty}</p>
		{/each}

		{#if !query}
			{#if plan.withoutNet.length > 0}<p class="mt-5 text-soft">{text.without(listed(plan.withoutNet))}</p>{/if}
			{#if plan.hosts.length > 0}
				<section class="card mt-5 overflow-hidden" aria-label={text.hosts}>
					<div class="px-5 py-4">
						<h2 class="text-xl font-semibold">{text.hosts}</h2>
						<p class="text-sm text-soft">{text.aboutHosts}</p>
					</div>
					<ul class="divide-y divide-line border-t border-line">
						{#each plan.hosts as host (host.name)}
							<li>
								<a class="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-5 py-3 hover:bg-sunken/50" href={resolve('/(app)/host/[node=node]', { node: host.name })}>
									<span><span class="font-medium">{host.name}</span> <span class="text-sm text-soft">{host.address ?? ''}</span></span>
									<span class="text-sm text-soft">
										{#each host.bridges as bridge (bridge.name)}<span class="block wrap-anywhere">{bridge.name} → {bridge.via}</span>{:else}{text.noBridge}{/each}
									</span>
								</a>
							</li>
						{/each}
					</ul>
				</section>
				{#if plan.hosts.some((host) => host.bridges.length === 0)}
					<p class="mt-2 text-sm text-soft">{text.bridgesHidden}</p>
				{/if}
			{/if}
			<section class="mt-8 text-sm text-soft">
				<h2 class="font-medium text-ink">{text.missing.title}</h2>
				<ul class="mt-1 grid list-disc gap-1 pl-5">
					<li>{text.missing.devices}</li>
					<li>{text.missing.vms}</li>
				</ul>
			</section>
		{/if}
	</div>
{/if}
