<script lang="ts">
	import Meter from '#lib/components/Meter.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import { forecastText } from '#lib/backups.ts';
	import { formatBytes, share } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const home = $derived(data.home.ok ? data.home.value : null);
	const others = $derived(home?.overview.storages.filter((s) => s.type !== 'lvmthin') ?? []);
	const limit = $derived((home?.poolLimit ?? 85) / 100);
	const errorFor = (node: string) => home?.overview.poolErrors.find((e) => e.node === node);
</script>

<svelte:head><title>Speicher · ProxmoxManager</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
{:else if home}
	<h1 class="text-3xl font-semibold tracking-tight">Speicher</h1>
	<p class="mt-1 max-w-2xl text-soft">
		Auf den Thin-Pools liegen die Dienste. Ab {home.poolLimit} % meldet sich die Startseite. Die Prognose folgt dem Verlauf der letzten 30 Tage.
	</p>

	<div class="mt-6 grid gap-3 sm:gap-4 lg:grid-cols-3">
		{#each home.overview.nodes as node (node.name)}
			{const pools = $derived(home.overview.pools.filter((pool) => pool.node === node.name))}
			{const problem = $derived(errorFor(node.name))}
			<section class="card p-5">
				<h2 class="section-title">{node.name}</h2>
				{#if !node.online}
					<p class="mt-3 text-soft">Der Host ist offline, der Füllstand ist unbekannt.</p>
				{:else if problem}
					<p class="mt-3">Der Füllstand ist nicht lesbar.</p>
					<details class="mt-1 text-sm text-soft">
						<summary class="py-1">Originalmeldung</summary>
						<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{problem.detail}</p>
					</details>
				{:else}
					{#each pools as pool (`${pool.vg}/${pool.name}`)}
						<div class="mt-4 grid gap-4">
							{#if data.tech || pools.length > 1}<p class="font-mono text-sm text-soft">{pool.vg}/{pool.name}</p>{/if}
							<Meter
								label="Daten"
								value={share(pool.used, pool.size)}
								detail="{formatBytes(pool.size - pool.used)} frei von {formatBytes(pool.size)}"
								warnAt={limit}
								badAt={0.95}
							/>
							<p class="-mt-2 text-sm">{forecastText(data.forecasts?.pools[`${pool.node}/${pool.vg}/${pool.name}`])}</p>
							<Meter
								label="Metadaten"
								value={share(pool.metaUsed, pool.metaSize)}
								detail={data.tech ? `${formatBytes(pool.metaUsed)} von ${formatBytes(pool.metaSize)}` : ''}
								warnAt={limit}
								badAt={0.95}
							/>
						</div>
					{:else}
						<p class="mt-3 text-soft">Hier gibt es keinen Thin-Pool.</p>
					{/each}
				{/if}
			</section>
		{/each}
	</div>

	{#if others.length > 0}
		<h2 class="section-title mt-10 mb-3">Weiterer Speicher</h2>
		<ul class="card divide-y divide-line">
			{#each others as storage (`${storage.node}/${storage.name}`)}
				<li class="p-5">
					{#if storage.available}
						<Meter
							label="{storage.name} · {storage.node ?? 'alle Hosts'}"
							value={share(storage.used, storage.size)}
							detail="{formatBytes(storage.used)} von {formatBytes(storage.size)}{data.tech ? ` · ${storage.type} · ${storage.content.join(', ')}` : ''}"
						/>
						<p class="mt-1 text-sm">{forecastText(data.forecasts?.storages[`${storage.node ?? '*'}/${storage.name}`])}</p>
					{:else}
						<p class="text-soft">{storage.name} · {storage.node ?? 'alle Hosts'}</p>
						<p>Gerade nicht verfügbar</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/if}
