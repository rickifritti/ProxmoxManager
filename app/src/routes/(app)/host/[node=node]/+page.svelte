<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Server from '@lucide/svelte/icons/server';
	import { resolve } from '$app/paths';
	import { locale } from '#lib/i18n/index.ts';
	import Meter from '#lib/components/Meter.svelte';
	import NetworkCharts from '#lib/components/NetworkCharts.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import RangeTabs from '#lib/components/RangeTabs.svelte';
	import ServiceIcon from '#lib/components/ServiceIcon.svelte';
	import ServiceState from '#lib/components/ServiceState.svelte';
	import StatusPill from '#lib/components/StatusPill.svelte';
	import UsageCharts from '#lib/components/UsageCharts.svelte';
	import { formatBytes, formatDuration, formatPercent, share } from '#lib/format.ts';
	import { noUpdateReason } from '#lib/updates.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const kinds: Record<string, string> = {
		bridge: 'Bridge', OVSBridge: 'Bridge', bond: 'Bündel', OVSBond: 'Bündel', eth: 'Netzwerkkarte', vlan: 'VLAN'
	};
	const load = new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
</script>

<svelte:head><title>{data.found ? data.node.name : 'Keine Verbindung'} · ProxmoxManager</title></svelte:head>

<div>
<a href={resolve('/(app)')} class="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-soft hover:bg-sunken">
	<ArrowLeft size={18} aria-hidden="true" />Übersicht
</a>

{#if !data.found}
	<ProblemCard problem={data.problem} large />
{:else}
	{const { node, host, pools, storages, guests, poolLimit } = $derived(data)}
	{const details = $derived(host?.details.ok ? host.details.value : null)}
	<header class="flex flex-wrap items-center gap-4">
		<div class="rounded-2xl border border-line bg-card p-4"><Server size={30} strokeWidth={1.75} aria-hidden="true" /></div>
		<div class="min-w-0 flex-1">
			<h1 class="text-3xl font-semibold tracking-tight wrap-anywhere">{node.name}</h1>
			<p class="text-sm text-soft">Proxmox-Host{details?.version ? ` · Version ${details.version}` : ''}</p>
		</div>
	</header>

	<section class="card mt-6 p-5 sm:p-6">
		<h2 class="section-title">Zustand</h2>
		<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
			<StatusPill tone={node.online ? 'good' : 'bad'} label={node.online ? 'Online' : 'Offline'} />
			{#if node.online && node.uptime !== null}<span class="text-soft">seit {formatDuration(node.uptime)}</span>{/if}
		</div>
		{#if !node.online}
			<p class="mt-3 text-soft">Prüfe, ob er eingeschaltet ist und im Netz hängt. Bis er zurück ist, gibt es hier keine Werte.</p>
		{:else}
			<div class="mt-5 grid gap-5 sm:grid-cols-3">
				<Meter label="CPU" value={node.cpu} detail="{node.cores ?? '?'} Threads" />
				<Meter label="RAM" value={share(node.mem, node.maxMem)} detail="{formatBytes(node.mem)} von {formatBytes(node.maxMem)}" warnAt={0.9} badAt={0.97} />
				{#if details}
					<Meter label="Systemplatte" value={share(details.root, details.maxRoot)} detail="{formatBytes(details.root)} von {formatBytes(details.maxRoot)}" warnAt={0.9} badAt={0.97} />
				{/if}
			</div>
			{#if host && !host.details.ok}
				<div class="mt-5"><ProblemCard problem={host.details.problem} /></div>
			{:else if details}
				<dl class="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t border-line pt-4 text-sm">
					<dt class="text-soft">Prozessor</dt><dd>{details.cpuModel ?? 'unbekannt'}</dd>
					{#if data.tech}
						<dt class="text-soft">Kerne</dt><dd>{details.cores ?? '?'} Kerne, {details.threads ?? '?'} Threads</dd>
						<dt class="text-soft">Last (1, 5, 15 Min.)</dt><dd class="tabular-nums">{details.load.map((value) => load.format(value)).join(' · ') || 'unbekannt'}</dd>
						<dt class="text-soft">Swap</dt><dd>{details.maxSwap ? `${formatBytes(details.swap)} von ${formatBytes(details.maxSwap)}` : 'Keiner'}</dd>
						<dt class="text-soft">Kernel</dt><dd class="wrap-anywhere">{details.kernel ?? 'unbekannt'}</dd>
					{/if}
					<dt class="text-soft">Update-Helfer</dt><dd>{host?.helperProblem ? `${host.helperProblem.title}. ${host.helperProblem.hint}` : 'Verbunden'}</dd>
				</dl>
			{/if}
		{/if}
	</section>

	{#if host}
		<section class="card mt-4 p-5 sm:p-6">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<h2 class="section-title">Verlauf</h2>
				<RangeTabs range={data.range} />
			</div>
			<div class="mt-4 grid gap-6">
				{#if host.history.ok}
					<UsageCharts history={host.history.value} maxMem={node.maxMem} range={data.range} />
				{:else}
					<ProblemCard problem={host.history.problem} />
				{/if}
			</div>
		</section>

		<section class="card mt-4 p-5 sm:p-6">
			<h2 class="section-title">Speicher</h2>
			<div class="mt-4 grid gap-5 sm:grid-cols-2">
				{#each pools as pool (`${pool.vg}/${pool.name}`)}
					<Meter label="Thin-Pool {pool.name}" value={share(pool.used, pool.size)} detail="{formatBytes(pool.used)} von {formatBytes(pool.size)} · Metadaten {formatPercent(share(pool.metaUsed, pool.metaSize))}" warnAt={poolLimit / 100} badAt={0.95} />
				{/each}
				{#each storages as storage (storage.name)}
					<Meter label="{storage.name}{storage.node === null ? ' (gemeinsam)' : ''}" value={share(storage.used, storage.size)} detail={storage.available ? `${formatBytes(storage.used)} von ${formatBytes(storage.size)}` : 'Gerade nicht erreichbar'} warnAt={0.9} badAt={0.97} />
				{/each}
			</div>
		</section>

		<section class="card mt-4 p-5 sm:p-6">
			<div class="flex flex-wrap items-baseline justify-between gap-x-4">
				<h2 class="section-title">Netzwerk</h2>
				<a class="-my-2.5 inline-flex min-h-11 items-center text-sm text-soft underline underline-offset-4 hover:text-ink" href={resolve('/(app)/netzwerk')}>Alle Netze ansehen</a>
			</div>
			{#if !host.network.ok}
				<div class="mt-3"><ProblemCard problem={host.network.problem} /></div>
			{:else}
				{const interfaces = $derived(host.network.value)}
				<ul class="mt-2 divide-y divide-line">
					{#each interfaces as entry (entry.name)}
						<li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-3">
							<div class="min-w-0">
								<p class="font-medium">{entry.name} {#if entry.comment}<span class="font-normal text-soft">· {entry.comment}</span>{/if}</p>
								<p class="text-sm text-soft">
									{kinds[entry.type] ?? entry.type}{entry.ports.length > 0 ? ` über ${entry.ports.join(', ')}` : ''}{entry.vlanAware ? ' · für VLANs eingerichtet' : ''}
								</p>
							</div>
							<div class="sm:text-right">
								{#each entry.addresses as address (address)}<p class="font-mono text-[0.9375rem] wrap-anywhere">{address}</p>{/each}
								{#if entry.gateway}<p class="text-sm text-soft">Gateway {entry.gateway}</p>{/if}
								{#if !entry.active}<p class="text-sm text-soft">Nicht aktiv</p>{/if}
							</div>
						</li>
					{:else}
						<li class="py-2 text-soft">Keine Schnittstellen sichtbar</li>
					{/each}
				</ul>
				{#if !interfaces.some((entry) => /bridge/i.test(entry.type))}
					<p class="mt-2 text-sm text-soft">
						Bridges fehlen hier wahrscheinlich, weil der API-Token sie nicht sehen darf. Dafür braucht die Rolle zusätzlich das Leserecht SDN.Audit.
					</p>
				{/if}
			{/if}
			{#if host.history.ok}
				<div class="mt-4 grid gap-6"><NetworkCharts history={host.history.value} range={data.range} /></div>
			{/if}
		</section>
	{/if}

	<section class="card mt-4 overflow-hidden">
		<h2 class="section-title px-5 pt-5 pb-2 sm:px-6">Dienste auf diesem Host</h2>
		<ul class="divide-y divide-line">
			{#each guests as service (service.vmid)}
				<li>
					<a class="flex min-h-14 items-center gap-3 px-5 py-2.5 hover:bg-sunken/50 sm:px-6" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(service.vmid) })}>
						<span class="text-soft"><ServiceIcon name={service.icon} size={20} /></span>
						<span class="min-w-0 flex-1">
							<span class="block truncate font-medium">{service.title}</span>
							{#if noUpdateReason(service)}<span class="block text-sm text-soft">{service.isOwn ? 'Diese App, Update in ihrer Konsole' : service.type === 'lxc' ? 'Update-Befehl geht nicht, Tag „community-script“ fehlt' : 'Update-Befehl geht nicht, ist eine VM'}</span>{/if}
						</span>
						{#if data.tech && service.status === 'running'}
							<span class="hidden text-sm text-soft tabular-nums sm:inline">CPU {formatPercent(service.cpu)} · RAM {formatBytes(service.mem)}</span>
						{/if}
						<ServiceState {service} />
					</a>
				</li>
			{:else}
				<li class="px-5 pb-5 text-soft sm:px-6">Keine</li>
			{/each}
		</ul>
	</section>
{/if}
</div>
