<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import { resolve } from '$app/paths';
	import { listed, t } from '#lib/i18n/index.ts';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceMark from '#lib/components/ServiceMark.svelte';
	import ServiceRing from '#lib/components/ServiceRing.svelte';
	import { matchesMac, matchesNetwork } from '#lib/network.ts';
	import type { Tone } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = t().network;
	let query = $state('');

	const plan = $derived(data.plan);
	/** One entry per service: yellow if its address is taken twice, grey if it is not known */
	const tones = $derived.by(() => {
		const rows = plan?.groups.flatMap((group) => group.rows) ?? [];
		const order: Tone[] = ['warn', 'good', 'off'];
		return data.services
			.map(({ vmid }) => rows.filter((row) => row.vmid === vmid))
			.filter((own) => own.length > 0)
			.map((own): Tone => (own.some((row) => row.double) ? 'warn' : own.some((row) => row.ip) ? 'good' : 'off'))
			.sort((a, b) => order.indexOf(a) - order.indexOf(b));
	});
	const known = $derived(tones.filter((tone) => tone !== 'off').length);
	const now = $derived.by(() => {
		const doubles = plan?.doubles.length ?? 0;
		if (doubles > 0) return { icon: Warn, css: 'text-warn', color: 'var(--warn-fill)', title: text.headline.double(doubles) };
		if (known === 0) return { icon: Help, css: 'text-soft', color: 'var(--ink-soft)', title: text.headline.none };
		return { icon: Check, css: 'text-good', color: 'var(--good)', title: text.headline.good };
	});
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

		<section class="card lit mt-5" aria-label={t().overview.status} style:--glow={now.color}>
			<div class="flex items-center gap-5 p-5 sm:gap-6 sm:p-6">
				{#if tones.length > 0}<ServiceRing {tones} label={(_, all) => text.ring(known, all)} count={known} />{/if}
				<div class="min-w-0">
					<h2 class="flex items-center gap-2 text-xl font-semibold tracking-tight text-balance sm:text-2xl"><now.icon size={24} class="shrink-0 {now.css} max-sm:hidden" aria-hidden="true" />{now.title}</h2>
					<p class="mt-0.5 text-soft">{text.summary(t().general.services(tones.length), plan.groups.length, plan.hosts.length)}. {text.known(known)}</p>
				</div>
			</div>
			{#if plan.doubles.length > 0}
				<ul class="divide-y divide-line border-t border-line" aria-label={text.notices}>
					{#each plan.doubles as { ip, owners } (`${ip} ${owners.join()}`)}
						<li class="flex gap-3 px-5 py-4 sm:gap-4 sm:px-6">
							<Warn size={22} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
							<div class="min-w-0">
								<p class="font-semibold wrap-anywhere">{text.double.title(ip)}</p>
								<p class="text-sm text-soft wrap-anywhere sm:text-base">{text.double.text(listed(owners))}</p>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<input class="field mt-5" type="search" bind:value={query} placeholder={text.search} aria-label={text.search} autocomplete="off" autocapitalize="none" spellcheck="false" />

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
						{const service = $derived(data.services.find(({ vmid }) => vmid === row.vmid))}
						<li>
							<a class="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2.5 hover:bg-sunken/50 sm:grid-cols-[auto_1.5fr_1.4fr_4rem_1fr] sm:gap-x-4 sm:px-5" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(row.vmid) })}>
								<span class="mark-tile size-9 max-sm:row-span-2"><ServiceMark icon={service?.icon ?? 'box'} logo={service?.logo} size={19} /></span>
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
								{#if row.mac && matchesMac(row, query)}<span class="order-5 col-span-full pl-12 font-mono text-sm text-soft">{row.mac}</span>{/if}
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
