<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { t } from '#lib/i18n/index.ts';
	import Meter from '#lib/components/Meter.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ShareRing from '#lib/components/ShareRing.svelte';
	import { forecastText } from '#lib/backups.ts';
	import { formatBytes, formatPercent, share } from '#lib/format.ts';
	import { fullestPool, POOL_BAD, poolShare } from '#lib/storage.ts';
	import type { Forecast, ThinPool } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = t().storage;
	const home = $derived(data.home.ok ? data.home.value : null);
	const others = $derived(home?.overview.storages.filter((s) => s.type !== 'lvmthin') ?? []);
	const limit = $derived((home?.poolLimit ?? 85) / 100);
	const forecastOf = (pool: ThinPool) => data.forecasts?.pools[`${pool.node}/${pool.vg}/${pool.name}`];
	const fullest = $derived(fullestPool(home?.overview.pools ?? []));
	/** Hosts whose pools cannot be read now, so nothing can be said about them */
	const unread = $derived((home?.overview.nodes ?? []).filter((node) => !node.online || errorFor(node.name)).map((node) => node.name));
	const now = $derived.by(() => {
		const used = fullest ? poolShare(fullest).share : 0;
		if (fullest && used >= limit) {
			const color = used >= POOL_BAD ? 'var(--bad)' : 'var(--warn-fill)';
			return { icon: used >= POOL_BAD ? X : Warn, css: used >= POOL_BAD ? 'text-bad' : 'text-warn', color, ring: color, named: true, title: text.headline.low(fullest.node) };
		}
		if (unread.length > 0) return { icon: Help, css: 'text-soft', color: 'var(--ink-soft)', ring: 'var(--good)', named: false, title: text.headline.unread(unread.join(', ')) };
		if (!fullest) return { icon: Help, css: 'text-soft', color: 'var(--ink-soft)', ring: 'var(--ink-soft)', named: false, title: text.headline.none };
		return { icon: Check, css: 'text-good', color: 'var(--good)', ring: 'var(--good)', named: false, title: text.headline.good };
	});
	/** Only what fills up soon should stand out. */
	const calm = (forecast: Forecast | undefined) => (forecast && 'days' in forecast ? '' : 'text-soft');
	const errorFor = (node: string) => home?.overview.poolErrors.find((e) => e.node === node);
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
{:else if home}
	<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>

	<section class="card lit mt-5 flex items-center gap-5 p-5 sm:gap-6 sm:p-6" aria-label={text.status} style:--glow={now.color}>
		{#if fullest}<ShareRing value={poolShare(fullest).share} color={now.ring} caption={fullest.node} />{/if}
		<div class="min-w-0">
			<h2 class="flex items-center gap-2 text-xl font-semibold tracking-tight text-balance sm:text-2xl"><now.icon size={24} class="shrink-0 {now.css} max-sm:hidden" aria-hidden="true" />{now.title}</h2>
			{#if fullest}
				{const left = $derived(formatBytes(fullest.size - fullest.used))}
				<p class="mt-0.5 text-soft">{poolShare(fullest).meta ? text.aboutMeta : `${now.named ? text.free(left) : text.freeOn(fullest.node, left)} ${forecastText(forecastOf(fullest))}`}</p>
			{/if}
		</div>
	</section>

	<h2 class="section-title mt-8 mb-3">{text.pools}</h2>
	<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
		{#each home.overview.nodes as node (node.name)}
			{const pools = $derived(home.overview.pools.filter((pool) => pool.node === node.name))}
			{const problem = $derived(errorFor(node.name))}
			<section class="card p-5">
				<h3 class="section-title">{node.name}</h3>
				{#if !node.online}
					<p class="mt-3 text-soft">{text.offline}</p>
				{:else if problem}
					<p class="mt-3">{text.unreadable}</p>
					<details class="mt-1 text-sm text-soft">
						<summary class="fold py-1">{t().general.original}</summary>
						<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{problem.detail}</p>
					</details>
				{:else}
					{#each pools as pool (`${pool.vg}/${pool.name}`)}
						<div class="mt-4 grid gap-4">
							{#if data.tech || pools.length > 1}<p class="font-mono text-sm text-soft">{pool.vg}/{pool.name}</p>{/if}
							<Meter
								label={text.data}
								value={share(pool.used, pool.size)}
								detail={text.freeOf(formatBytes(pool.size - pool.used), formatBytes(pool.size))}
								warnAt={limit}
								badAt={POOL_BAD}
							/>
							<p class="-mt-2 text-sm {calm(forecastOf(pool))}">{forecastText(forecastOf(pool))}</p>
							<Meter
								label={text.meta}
								value={share(pool.metaUsed, pool.metaSize)}
								detail={data.tech ? text.usedOf(formatBytes(pool.metaUsed), formatBytes(pool.metaSize)) : ''}
								warnAt={limit}
								badAt={POOL_BAD}
							/>
						</div>
					{:else}
						<p class="mt-3 text-soft">{text.noPool}</p>
					{/each}
				{/if}
			</section>
		{/each}
	</div>

	<p class="mt-2 px-1 text-sm text-soft">{text.hint(formatPercent(home.poolLimit / 100))}</p>

	{#if others.length > 0}
		<h2 class="section-title mt-8 mb-3">{text.others}</h2>
		<ul class="grid grid-cols-1 gap-3 sm:grid-cols-2">
			{#each others as storage (`${storage.node}/${storage.name}`)}
				<li class="card p-5">
					{#if storage.available}
						<Meter
							label="{storage.name} · {storage.node ?? text.allHosts}"
							value={share(storage.used, storage.size)}
							detail="{text.usedOf(formatBytes(storage.used), formatBytes(storage.size))}{data.tech ? ` · ${storage.type} · ${storage.content.join(', ')}` : ''}"
						/>
						{const forecast = $derived(data.forecasts?.storages[`${storage.node ?? '*'}/${storage.name}`])}
						<p class="mt-1 text-sm {calm(forecast)}">{forecastText(forecast)}</p>
					{:else}
						<p class="text-soft">{storage.name} · {storage.node ?? text.allHosts}</p>
						<p>{text.unavailable}</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/if}
