<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Server from '@lucide/svelte/icons/server';
	import { resolve } from '$app/paths';
	import { locale, t } from '#lib/i18n/index.ts';
	import Gauge from '#lib/components/Gauge.svelte';
	import Meter from '#lib/components/Meter.svelte';
	import NetworkCharts from '#lib/components/NetworkCharts.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import RangeTabs from '#lib/components/RangeTabs.svelte';
	import ServiceMark from '#lib/components/ServiceMark.svelte';
	import ServiceState from '#lib/components/ServiceState.svelte';
	import StatusPill from '#lib/components/StatusPill.svelte';
	import UsageCharts from '#lib/components/UsageCharts.svelte';
	import { formatBytes, formatDuration, formatPercent, share } from '#lib/format.ts';
	import { noUpdate } from '#lib/updates.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const text = t().host;
	const { usedOf } = t().storage;
	/** The types that Proxmox names */
	const kinds = new Map([
		['bridge', text.kinds.bridge], ['OVSBridge', text.kinds.bridge], ['bond', text.kinds.bond], ['OVSBond', text.kinds.bond],
		['eth', text.kinds.card], ['vlan', text.kinds.vlan]
	]);
	const load = new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
</script>

<svelte:head><title>{data.found ? data.node.name : t().general.noConnection} · ProxmoxManager</title></svelte:head>

<div>
<a href={resolve('/(app)')} class="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-soft hover:bg-sunken">
	<ArrowLeft size={18} aria-hidden="true" />{t().menu.overview}
</a>

{#if !data.found}
	<ProblemCard problem={data.problem} large />
{:else}
	{const { node, host, pools, storages, guests, poolLimit } = $derived(data)}
	{const details = $derived(host?.details.ok ? host.details.value : null)}
	<div class="grid grid-cols-1 gap-4">
	<section class="card lit p-5 sm:p-6" aria-label={text.state} style:--glow={node.online ? 'var(--good)' : 'var(--bad)'}>
		<header class="flex flex-wrap items-center gap-4">
			<div class="mark-tile size-16 {node.online ? '' : 'down'}"><Server size={32} strokeWidth={1.75} class={node.online ? 'text-soft' : ''} aria-hidden="true" /></div>
			<div class="min-w-0 flex-1">
				<h1 class="text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl">{node.name}</h1>
				<div class="flex flex-wrap items-center gap-x-2">
					<StatusPill tone={node.online ? 'good' : 'bad'} label={node.online ? text.online : text.offline} />
					{#if node.online && node.uptime !== null}<span class="text-sm text-soft">{text.since(formatDuration(node.uptime))}</span>{/if}
				</div>
			</div>
			<p class="text-sm text-soft max-sm:w-full sm:text-right">{text.kind}{#if details?.version}<span class="px-1 sm:hidden">·</span><br class="max-sm:hidden" />{text.version(details.version)}{/if}</p>
		</header>
		{#if !node.online}
			<p class="mt-4 text-soft">{text.offlineHint}</p>
		{:else}
			<div class="mt-6 grid gap-x-1 gap-y-5 sm:grid-cols-3 sm:gap-x-6 {details ? 'grid-cols-3' : 'grid-cols-2'}">
				<Gauge label={text.cpu} value={node.cpu} detail={text.threads(node.cores)} />
				<Gauge label={text.ram} value={share(node.mem, node.maxMem)} detail={usedOf(formatBytes(node.mem), formatBytes(node.maxMem))} warnAt={0.9} badAt={0.97} />
				{#if details}
					<Gauge label={text.systemDisk} value={share(details.root, details.maxRoot)} detail={usedOf(formatBytes(details.root), formatBytes(details.maxRoot))} warnAt={0.9} badAt={0.97} />
				{/if}
			</div>
			{#if host && !host.details.ok}
				<div class="mt-5"><ProblemCard problem={host.details.problem} /></div>
			{:else if details}
				<dl class="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t border-line pt-4 text-sm">
					<dt class="text-soft">{text.processor}</dt><dd>{details.cpuModel ?? t().general.unknown}</dd>
					{#if data.tech}
						<dt class="text-soft">{text.cores}</dt><dd>{text.coresAndThreads(details.cores, details.threads)}</dd>
						<dt class="text-soft">{text.load}</dt><dd class="tabular-nums">{details.load.map((value) => load.format(value)).join(' · ') || t().general.unknown}</dd>
						<dt class="text-soft">{text.swap}</dt><dd>{details.maxSwap ? usedOf(formatBytes(details.swap), formatBytes(details.maxSwap)) : text.noSwap}</dd>
						<dt class="text-soft">{text.kernel}</dt><dd class="wrap-anywhere">{details.kernel ?? t().general.unknown}</dd>
					{/if}
					<dt class="text-soft">{text.helper}</dt><dd>{host?.helperProblem ? `${host.helperProblem.title}. ${host.helperProblem.hint}` : text.connected}</dd>
				</dl>
			{/if}
		{/if}
	</section>

	<section class="card overflow-hidden">
		<h2 class="section-title px-5 pt-5 pb-2 sm:px-6">{text.services}</h2>
		<ul class="grid grid-cols-1 gap-x-2 px-2 pb-3 sm:grid-cols-2 sm:px-3 lg:grid-cols-3">
			{#each guests as service (service.vmid)}
				{const why = $derived(noUpdate(service))}
				{const down = $derived(service.tone === 'bad')}
				<li>
					<a class="flex min-h-15 items-center gap-3 rounded-2xl px-3 py-2 hover:bg-sunken/50" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(service.vmid) })}>
						<span class="mark-tile size-10 {down ? 'down' : ''}"><ServiceMark icon={service.icon} logo={service.logo} size={20} {down} /></span>
						<span class="min-w-0 flex-1">
							<span class="block truncate font-medium">{service.title}</span>
							{#if why}<span class="block text-xs text-soft">{text.noUpdate[why]}</span>{/if}
							{#if data.tech && service.status === 'running'}
								<span class="block truncate text-xs text-soft tabular-nums">{text.cpu} {formatPercent(service.cpu)} · {text.ram} {formatBytes(service.mem)}</span>
							{/if}
						</span>
						<ServiceState {service} quiet />
					</a>
				</li>
			{:else}
				<li class="px-3 pb-3 text-soft">{text.noServices}</li>
			{/each}
		</ul>
	</section>

	{#if host}
		<section class="card p-5 sm:p-6">
			<h2 class="section-title">{text.storage}</h2>
			<div class="mt-4 grid gap-5 sm:grid-cols-2">
				{#each pools as pool (`${pool.vg}/${pool.name}`)}
					<Meter label={text.pool(pool.name)} value={share(pool.used, pool.size)} detail="{usedOf(formatBytes(pool.used), formatBytes(pool.size))} · {text.metadata(formatPercent(share(pool.metaUsed, pool.metaSize)))}" warnAt={poolLimit / 100} badAt={0.95} />
				{/each}
				{#each storages as storage (storage.name)}
					<Meter label={storage.node === null ? text.shared(storage.name) : storage.name} value={share(storage.used, storage.size)} detail={storage.available ? usedOf(formatBytes(storage.used), formatBytes(storage.size)) : text.unreachable} warnAt={0.9} badAt={0.97} />
				{/each}
			</div>
		</section>

		<section class="card p-5 sm:p-6">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<h2 class="section-title">{text.history}</h2>
				<RangeTabs range={data.range} />
			</div>
			{#if host.history.ok}
				<div class="mt-4 grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2">
					<UsageCharts history={host.history.value} maxMem={node.maxMem} range={data.range} />
					<NetworkCharts history={host.history.value} range={data.range} />
				</div>
			{:else}
				<div class="mt-4"><ProblemCard problem={host.history.problem} /></div>
			{/if}
		</section>

		<section class="card p-5 sm:p-6">
			<div class="flex flex-wrap items-baseline justify-between gap-x-4">
				<h2 class="section-title">{t().network.title}</h2>
				<a class="-my-2.5 inline-flex min-h-11 items-center text-sm text-soft underline underline-offset-4 hover:text-ink" href={resolve('/(app)/netzwerk')}>{t().network.showAll}</a>
			</div>
			{#if !host.network.ok}
				<div class="mt-3"><ProblemCard problem={host.network.problem} /></div>
			{:else}
				{const interfaces = $derived(host.network.value)}
				<ul class="mt-2 divide-y divide-line">
					{#each interfaces as entry (entry.name)}
						{const kind = $derived(kinds.get(entry.type) ?? entry.type)}
						<li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-3">
							<div class="min-w-0">
								<p class="font-medium">{entry.name} {#if entry.comment}<span class="font-normal text-soft">· {entry.comment}</span>{/if}</p>
								<p class="text-sm text-soft">
									{entry.ports.length > 0 ? text.over(kind, entry.ports.join(', ')) : kind}{entry.vlanAware ? ` · ${text.vlanAware}` : ''}
								</p>
							</div>
							<div class="sm:text-right">
								{#each entry.addresses as address (address)}<p class="font-mono text-[0.9375rem] wrap-anywhere">{address}</p>{/each}
								{#if entry.gateway}<p class="text-sm text-soft">{t().network.gateway(entry.gateway)}</p>{/if}
								{#if !entry.active}<p class="text-sm text-soft">{text.inactive}</p>{/if}
							</div>
						</li>
					{:else}
						<li class="py-2 text-soft">{text.noInterfaces}</li>
					{/each}
				</ul>
				{#if !interfaces.some((entry) => /bridge/i.test(entry.type))}
					<p class="mt-2 text-sm text-soft">{t().network.bridgesHidden}</p>
				{/if}
			{/if}
		</section>
	{/if}
	</div>
{/if}
</div>
