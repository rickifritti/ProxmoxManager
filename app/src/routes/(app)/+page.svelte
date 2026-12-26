<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Drive from '@lucide/svelte/icons/hard-drive';
	import Shield from '@lucide/svelte/icons/shield-check';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import { formatMoment, formatPercent, share } from '#lib/format.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import LightMeter from '#lib/components/LightMeter.svelte';
	import PowerIcon from '#lib/components/PowerIcon.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import SelfUpdateBanner from '#lib/components/SelfUpdateBanner.svelte';
	import QuietDialog from '#lib/components/QuietDialog.svelte';
	import ServiceCard from '#lib/components/ServiceCard.svelte';
	import ServiceRing from '#lib/components/ServiceRing.svelte';
	import StatusPill from '#lib/components/StatusPill.svelte';
	import { fullestPool, POOL_BAD, poolShare } from '#lib/storage.ts';
	import type { AttentionItem, Service, Tone } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const control = getControl();
	const text = t().overview;
	const { menu, services: names } = t();
	const home = $derived(data.home.ok ? data.home.value : null);
	const updates = $derived(home?.services.filter((s) => s.update?.state === 'available').length ?? 0);
	const favorites = $derived(home?.services.filter((s) => s.favorite) ?? []);
	const others = $derived(home?.services.filter((s) => !s.favorite) ?? []);
	/** Off on purpose. A service that should run has the tone "bad" and is never folded away. */
	const isOff = (s: Service) => s.tone === 'off' && !s.busy && !s.updating && !control.pending[s.vmid];
	const shown = $derived(others.filter((s) => !isOff(s)));
	const hidden = $derived(others.filter(isOff));

	const state = $derived.by(() => {
		if (home?.items.some((item) => item.tone === 'bad')) return { icon: X, css: 'text-bad', color: 'var(--bad)' };
		if (home && home.items.length > 0) return { icon: Warn, css: 'text-warn', color: 'var(--warn-fill)' };
		if (home && home.services.length > 0) return { icon: Check, css: 'text-good', color: 'var(--good)' };
		return { icon: Help, css: 'text-soft', color: 'var(--ink-soft)' };
	});
	const order: Tone[] = ['bad', 'warn', 'unknown', 'good', 'off'];
	const isStarting = (s: Service) => s.busy === 'start' || control.pending[s.vmid] === 'start';
	/** The ring only tells what runs. Everything else is in the list below it. */
	const tones = $derived(
		(home?.services ?? []).map((s): Tone => (s.status === 'running' ? 'good' : isStarting(s) ? 'warn' : s.tone)).sort((a, b) => order.indexOf(a) - order.indexOf(b))
	);
	const summary = $derived.by(() => {
		const count = (wanted: Tone) => tones.filter((tone) => tone === wanted).length;
		const [starting, down, unknown, off] = [count('warn'), count('bad'), count('unknown'), count('off')];
		return [
			text.summary.running(count('good')),
			starting > 0 ? text.summary.starting(starting) : '',
			down > 0 ? text.summary.down(down) : '',
			unknown > 0 ? text.summary.unknown(unknown) : '',
			off > 0 ? text.summary.off(off) : ''
		].filter(Boolean).map((part) => part.replace(' ', '\u00a0')).join(', ');
	});
	const facts = $derived.by(() => {
		if (!home) return [];
		const backups = Object.values(home.backups).filter((info) => !info.exempt);
		const saved = backups.filter((info) => info.tone === 'good').length;
		const backupTone = backups.some((info) => info.tone === 'bad') || home.failedJobs.length > 0 ? 'var(--bad)' : backups.some((info) => info.tone === 'warn') ? 'var(--warn-fill)' : null;
		const pool = fullestPool(home.overview.pools);
		const fullest = pool && { node: pool.node, share: poolShare(pool).share };
		const poolTone = !fullest || fullest.share * 100 < home.poolLimit ? null : fullest.share < POOL_BAD ? 'var(--warn-fill)' : 'var(--bad)';
		return [
			{ label: menu.updates, icon: Update, href: resolve('/(app)/updates'), value: String(updates), text: text.facts.available, color: null },
			{ label: menu.backups, icon: Shield, href: resolve('/(app)/backups'), value: `${saved}/${backups.length}`, text: text.facts.saved, color: backupTone },
			...(fullest ? [{ label: menu.storage, icon: Drive, href: resolve('/(app)/speicher'), value: formatPercent(fullest.share), text: home.overview.pools.length > 1 ? text.facts.onHost(fullest.node) : text.facts.used, color: poolTone }] : [])
		];
	});

	const serviceOf = ({ target }: AttentionItem) =>
		target.kind === 'service' ? home?.services.find((s) => s.vmid === target.vmid) : undefined;
	/** One service is settled with a click. For several, the user picks which ones. */
	function quiet(item: AttentionItem) {
		if (!item.quiet) return;
		const { kind, vmids } = item.quiet;
		if (vmids.length > 1) control.choosing = item;
		else void control.quiet(kind, (home?.services ?? []).filter((s) => vmids.includes(s.vmid)).map(({ vmid, title }) => ({ vmid, title })));
	}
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

<svelte:head><title>{home ? home.headline : t().general.noConnection} · ProxmoxManager</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
	{#if data.selfUpdate}<SelfUpdateBanner info={data.selfUpdate} csrf={data.csrf} />{/if}
{:else if home}
	<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>

	<section class="card lit mt-5" aria-label={text.status} style:--glow={state.color}>
		<div class="flex flex-wrap items-center gap-x-8 gap-y-5 p-5 sm:p-6">
			<div class="flex min-w-0 flex-1 basis-80 items-center gap-5 sm:gap-6">
				{#if home.services.length > 0}<ServiceRing {tones} label={text.ring.running} />{/if}
				<div class="min-w-0">
					<h2 class="flex items-center gap-2 text-xl font-semibold tracking-tight text-balance sm:text-2xl"><state.icon size={24} class="shrink-0 {state.css} max-sm:hidden" aria-hidden="true" />{home.headline}</h2>
					<p class="mt-0.5 text-soft">
						{#if home.services.length > 0}{summary}{:else}{text.nothingVisible}{/if}
					</p>
				</div>
			</div>
			{#if home.services.length > 0}
				<ul class="flex gap-2 max-lg:w-full max-[374px]:gap-1.5" aria-label={text.glance}>
					{#each facts as fact (fact.label)}
						<li class="flex-1 lg:w-32">
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
							<a class="block h-full rounded-2xl border border-line bg-card/70 px-3 py-2.5 transition-colors hover:border-soft/50 max-[374px]:px-2 sm:px-4" href={fact.href}>
								<span class="flex items-center gap-1.5 text-xs text-soft sm:text-sm"><fact.icon size={15} class="shrink-0 max-[359px]:hidden" aria-hidden="true" />{fact.label}</span>
								<span class="mt-0.5 flex items-center gap-2 text-xl font-semibold tracking-tight whitespace-nowrap tabular-nums max-[374px]:gap-1 max-[374px]:text-base">
									{fact.value}
									{#if fact.color}<span class="glow size-2 rounded-full bg-(--glow)" style:--glow={fact.color}></span>{/if}
								</span>
								<span class="block text-xs text-soft">{fact.text}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		{#if home.items.length > 0}
			<ul class="divide-y divide-line border-t border-line" aria-label={text.needsYou}>
				{#each home.items as item (item.id)}
					{const href = $derived(hrefOf(item))}
					{const service = $derived(serviceOf(item))}
					<li class="relative flex flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:flex-nowrap sm:gap-x-4 sm:px-5 {href ? 'hover:bg-sunken/50' : ''}">
						<div class={item.tone === 'bad' ? 'text-bad' : 'text-warn'}>
							{#if item.tone === 'bad'}<X size={22} aria-label={text.bad} />{:else}<Warn size={22} aria-label={text.warning} />{/if}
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
						{#if item.quiet || service?.actions.includes('start')}
							<div class="relative order-last flex w-full gap-2 sm:order-none sm:w-auto">
								{#if item.quiet}
									{const { kind, vmids } = $derived(item.quiet)}
									{const label = $derived(kind === 'mayBeOff' ? text.mayBeOff : vmids.length > 1 ? `${text.noBackup} …` : text.noBackup)}
									<button class="btn flex-1 whitespace-nowrap" disabled={control.saving} aria-label={service ? `${service.title}: ${label}` : label} onclick={() => quiet(item)}>{label}</button>
								{/if}
								{#if service?.actions.includes('start')}
									<button class="btn btn-main flex-1" disabled={Boolean(control.pending[service.vmid])} aria-label={names.power.start.of(service.title)} onclick={() => control.run(service, 'start')}>
										<PowerIcon action="start" />{names.power.start.label}
									</button>
								{/if}
							</div>
						{/if}
						{#if href}<ChevronRight size={20} class="shrink-0 text-soft" aria-hidden="true" />{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if data.selfUpdate}<SelfUpdateBanner info={data.selfUpdate} csrf={data.csrf} />{/if}

	{#if home.oldHelpers.length > 0}
		<a class="card mt-6 block px-5 py-3.5 hover:bg-sunken/50" href={resolve('/(app)/einstellungen/update-helfer')}>
			<span class="block font-medium">{text.updateHelpers(home.oldHelpers.join(', '))}</span>
			<span class="block text-sm text-soft">{text.showCommand}</span>
		</a>
	{/if}

	{#if home.scheduled}
		<a class="card mt-6 block px-5 py-3.5 hover:bg-sunken/50" href={home.scheduled.kind === 'os' ? resolve('/(app)/updates?art=os') : resolve('/(app)/updates')}>
			<span class="block font-medium">{text.scheduled[home.scheduled.kind](home.scheduled.text)}</span>
			<span class="block text-sm text-soft">{formatMoment(home.scheduled.at)} · {text.lookAndHide}</span>
		</a>
	{/if}

	{#if favorites.length > 0}
		<section class="mt-10">
			<h2 class="section-title mb-3">{text.favorites}</h2>
			{@render cards(favorites)}
		</section>
	{/if}
	{#if others.length > 0}
		<section class="mt-10">
			<h2 class="section-title mb-3">{text.others}</h2>
			{#if shown.length > 0}{@render cards(shown)}{/if}
			{#if hidden.length > 0}
				<details class="group {shown.length > 0 ? 'mt-3' : ''}">
					<summary class="card flex min-h-14 list-none items-center justify-between gap-3 px-4 sm:px-5 [&::-webkit-details-marker]:hidden">
						<span class="font-medium">{text.switchedOff} <span class="font-normal text-soft">({hidden.length})</span></span>
						<ChevronDown size={20} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
					</summary>
					<div class="mt-3">{@render cards(hidden)}</div>
				</details>
			{/if}
		</section>
	{/if}

	<section class="mt-10">
		<h2 class="section-title mb-3">{text.hosts}</h2>
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each home.overview.nodes as node (node.name)}
				<li>
					<a class="card block h-full px-5 py-4 transition-colors hover:border-soft/50" href={resolve('/(app)/host/[node=node]', { node: node.name })}>
						<span class="flex items-center justify-between gap-3">
							<span class="truncate font-semibold">{node.name}</span>
							<StatusPill tone={node.online ? 'good' : 'bad'} label={node.online ? text.online : text.offline} quiet />
						</span>
						{#if node.online}
							<span class="mt-2 grid gap-1.5">
								<LightMeter label={names.card.cpu} value={node.cpu} />
								<LightMeter label={names.card.ram} value={share(node.mem, node.maxMem)} warnAt={0.9} badAt={0.97} />
							</span>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if home}<QuietDialog services={home.services} backups={home.backups} />{/if}

{#snippet cards(services: Service[])}
	<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
		{#each services as service (service.vmid)}
			<ServiceCard {service} tech={data.tech} csrf={data.csrf} />
		{/each}
	</div>
{/snippet}
