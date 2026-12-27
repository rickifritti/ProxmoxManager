<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Flame from '@lucide/svelte/icons/flame';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Printer from '@lucide/svelte/icons/printer';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { t } from '#lib/i18n/index.ts';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { buildReport, type Report } from '#lib/report.ts';
	import { scoreText, severity } from '#lib/security.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = t().report;

	const version = $derived(data.selfUpdate ? { now: data.selfUpdate.version, newer: data.selfUpdate.newer[0]?.version ?? null } : null);
	const report = $derived(data.found ? buildReport({ ...data, version }) : null);
	const securitySystems = $derived(report?.systems.filter((row) => row.securityPackages > 0).length ?? 0);
	const exploited = $derived(report?.holes?.filter((hole) => hole.exploited).length ?? 0);
	/** The browser suggests it as the name of the file. */
	const fileName = $derived(`${text.title} ProxmoxManager${data.found ? ` ${new Date(data.at * 1000).toLocaleDateString('sv-SE')}` : ''}`);

	const looks = {
		good: { icon: Check, css: 'text-good' },
		warn: { icon: Warn, css: 'text-warn' },
		bad: { icon: X, css: 'text-bad' },
		unknown: { icon: Help, css: 'text-soft' }
	};
	const levels = { bad: 'bg-bad-bg text-bad', warn: 'bg-warn-bg text-warn', low: 'bg-sunken text-ink', unknown: 'text-soft' };
	const worst = $derived(!report || report.findings.length === 0 ? 'good' : report.findings.some(({ tone }) => tone === 'bad') ? 'bad' : 'warn');
	const top = $derived(looks[worst]);

	/** "0" stands here only if the app really knows it. */
	function holesTile({ holes, holesState, exploitedKnown }: Report): { value: string; note: string; css: string } {
		if (holes === null) return { value: '–', note: text.tiles.notAsked, css: 'text-soft' };
		if (holes.length === 0) {
			if (holesState === 'checking') return { value: '–', note: text.tiles.holesChecking, css: 'text-soft' };
			if (holesState === 'unavailable') return { value: '–', note: text.tiles.holesUnavailable, css: 'text-warn' };
			return { value: '0', note: holesState === 'partly' ? text.tiles.holesPartly : text.tiles.holesNone, css: 'text-soft' };
		}
		const value = formatNumber(holes.length);
		if (exploited > 0) return { value, note: text.tiles.holesExploited(exploited), css: 'text-bad' };
		return { value, note: exploitedKnown ? text.tiles.holesOpen : text.tiles.exploitedUnknown, css: 'text-warn' };
	}

	const tiles = $derived(
		!report
			? []
			: [
					{ label: text.tiles.holes, ...holesTile(report) },
					{ label: text.tiles.security, value: formatNumber(report.systems.reduce((sum, row) => sum + row.securityPackages, 0)), note: text.tiles.securityOn(securitySystems), css: securitySystems > 0 ? 'text-warn' : 'text-soft' },
					{ label: text.tiles.backups, value: `${report.backups.good}/${report.backups.wanted}`, note: text.tiles.backedUp, css: report.backups.troubled.length > 0 ? 'text-warn' : 'text-soft' },
					{ label: text.tiles.signIn, value: data.found && data.secondFactor ? text.tiles.factorOn : text.tiles.factorOff, note: data.found && data.secondFactor ? text.tiles.factorOnText : text.tiles.factorOffText, css: data.found && data.secondFactor ? 'text-soft' : 'text-warn' }
				]
	);
</script>

<svelte:head><title>{fileName}</title></svelte:head>

{#if !data.found}
	<ProblemCard problem={data.problem} large />
{:else if report}
	<div class="mx-auto max-w-4xl print:max-w-none">
		<p class="mb-3 hidden text-lg font-semibold tracking-tight print:block">Proxmox<span class="text-accent">Manager</span></p>
		<div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
			<div>
				<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>
				<p class="mt-1 text-soft">{text.about} {text.asOf(formatDate(data.at))}</p>
			</div>
			<button class="btn btn-main max-sm:w-full print:hidden" onclick={() => window.print()}><Printer size={18} aria-hidden="true" />{text.save}</button>
		</div>
		{#if report.checking}<p class="mt-3 hidden text-sm font-medium text-warn print:block">{text.incomplete}</p>{/if}
		<p class="mt-3 text-sm text-soft print:hidden" role="status">{report.checking ? text.checking : `${text.saveHint} ${text.private}`}</p>

		<section class="card mt-5 break-inside-avoid overflow-hidden" aria-labelledby="open">
			<div class="flex items-center gap-3 p-5 sm:px-6">
				<top.icon size={28} class="shrink-0 {top.css}" aria-hidden="true" />
				<div>
					<h2 id="open" class="text-xl font-semibold tracking-tight">{report.findings.length > 0 ? text.headline.open(report.findings.length) : text.headline.good}</h2>
					<p class="text-sm text-soft">{text.headline.but}</p>
				</div>
			</div>
			<dl class="grid grid-cols-2 border-t border-line sm:grid-cols-4">
				{#each tiles as { label, value, note, css } (label)}
					<div class="flex flex-col border-line px-5 py-3.5 even:border-l max-sm:nth-[n+3]:border-t sm:not-first:border-l">
						<dt class="text-sm text-soft">{label}</dt>
						<dd class="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
						<dd class="text-sm {css}">{note}</dd>
					</div>
				{/each}
			</dl>
		</section>

		{#if report.findings.length > 0}
			<section class="mt-7" aria-labelledby="findings">
				<h2 id="findings" class="section-title mb-3">{text.findings.title}</h2>
				<ul class="card divide-y divide-line">
					{#each report.findings as finding (finding.id)}
						{const look = $derived(looks[finding.tone])}
						<li class="flex break-inside-avoid gap-3 px-5 py-3 sm:px-6">
							<look.icon size={20} class="mt-0.5 shrink-0 {look.css}" aria-hidden="true" />
							<div class="min-w-0">
								<p class="font-medium wrap-anywhere">{finding.title}</p>
								<p class="text-sm text-soft wrap-anywhere">{finding.text}</p>
							</div>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<section class="mt-7" aria-labelledby="systems">
			<h2 id="systems" class="section-title mb-3">{text.systems.title}</h2>
			{#if report.systems.length > 0}
				<div class="card overflow-hidden">
					<table class="w-full text-left text-sm">
						<thead class="text-soft max-sm:sr-only">
							<tr class="border-b border-line">
								<th class="px-5 py-2.5 font-medium sm:px-6" scope="col">{text.systems.name}</th>
								<th class="px-3 py-2.5 font-medium" scope="col">{text.systems.waiting}</th>
								<th class="px-5 py-2.5 font-medium sm:px-6" scope="col">{text.systems.holes}</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-line">
							{#each report.systems as row (row.id)}
								<tr class="break-inside-avoid align-top max-sm:block max-sm:px-5 max-sm:py-3">
									<th class="font-normal max-sm:block sm:px-6 sm:py-3" scope="row">
										<span class="block text-base font-medium wrap-anywhere">{row.name}</span>
										<span class="text-soft">{text.systems.kinds[row.kind]} · {row.os}</span>
									</th>
									<td class="max-sm:block sm:px-3 sm:py-3">{text.systems.packages(row.packages, row.securityPackages)}</td>
									<td class="max-sm:mt-1.5 max-sm:block sm:px-6 sm:py-3">
										{#if row.holes}
											<span class="flex flex-wrap items-center gap-x-2 gap-y-1">
												{#if row.holes.count > 0}
													<span class="font-medium tabular-nums">{text.systems.count(row.holes.count)}</span>
													{#if row.holes.best !== null}
														{const { label, level } = $derived(severity(row.holes.best))}
														<span class="rounded-full px-2.5 py-0.5 font-medium tabular-nums {levels[level]}">{scoreText(row.holes.best)} {label}</span>
													{/if}
													{#if row.holes.exploited > 0}<span class="inline-flex items-center gap-1 rounded-full bg-bad-bg px-2.5 py-0.5 font-medium text-bad"><Flame size={14} aria-hidden="true" />{text.systems.exploited(row.holes.exploited)}</span>{/if}
												{:else}
													<span class="text-soft">{text.systems.noHoles}</span>
												{/if}
											</span>
											{#if row.holes.unknown > 0}<span class="mt-0.5 block text-soft">{text.systems.partly(row.holes.unknown)}</span>{/if}
										{:else}
											<span class="text-soft">{row.checking ? text.systems.checking : data.security === null ? text.systems.notAsked : text.systems.unknown}</span>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<p class="text-soft">{text.systems.none}</p>
			{/if}
			{#if report.current.length > 0}<p class="mt-2.5 px-1 text-sm text-soft">{text.systems.current(report.current.length, report.current.join(', '))}</p>{/if}
		</section>

		<div class="mt-7 grid gap-x-6 gap-y-7 sm:grid-cols-2">
			<section class="break-inside-avoid" aria-labelledby="apps">
				<h2 id="apps" class="section-title mb-3">{text.apps.title}</h2>
				{#if report.apps.length > 0}
					<ul class="card divide-y divide-line">
						{#each report.apps as app (app.vmid)}
							<li class="flex flex-wrap justify-between gap-x-4 px-5 py-2.5 text-sm">
								<span class="font-medium wrap-anywhere">{app.name}</span>
								<span class="text-soft tabular-nums">{app.from} → {app.to}</span>
							</li>
						{/each}
					</ul>
					<p class="mt-2.5 px-1 text-sm text-soft">{text.apps.note}</p>
				{:else}
					<p class="text-soft">{text.apps.none}</p>
				{/if}
			</section>
			<section class="break-inside-avoid" aria-labelledby="backups">
				<h2 id="backups" class="section-title mb-3">{text.backups.title}</h2>
				<div class="card divide-y divide-line text-sm">
					<p class="px-5 py-2.5 font-medium">{text.backups.good(report.backups.good, report.backups.wanted)}</p>
					{#each report.backups.troubled as { vmid, name, tone, text: state } (vmid)}
						{const look = $derived(looks[tone])}
						<div class="flex gap-2.5 px-5 py-2.5">
							<look.icon size={16} class="mt-0.5 shrink-0 {look.css}" aria-hidden="true" />
							<p class="min-w-0 wrap-anywhere"><span class="font-medium">{name}</span><span class="block text-soft">{state}</span></p>
						</div>
					{/each}
				</div>
				{#if report.backups.exempt.length > 0}<p class="mt-2.5 px-1 text-sm text-soft">{text.backups.exempt(report.backups.exempt.join(', '))}</p>{/if}
			</section>
		</div>

		<section class="mt-7 break-inside-avoid" aria-labelledby="own">
			<h2 id="own" class="section-title mb-3">{text.own.title}</h2>
			<dl class="card divide-y divide-line text-sm">
				{#each report.own as line (line.id)}
					{const look = $derived(looks[line.tone])}
					<div class="flex items-center gap-3 px-5 py-2.5 sm:px-6">
						<look.icon size={16} class="shrink-0 {look.css}" aria-hidden="true" />
						<dt class="min-w-0 flex-1 font-medium wrap-anywhere">{line.label}</dt>
						<dd class="text-right text-soft">{line.value}</dd>
					</div>
				{/each}
			</dl>
		</section>

		<section class="mt-7 break-inside-avoid" aria-labelledby="unknown">
			<h2 id="unknown" class="section-title mb-3">{text.unknown.title}</h2>
			<ul class="grid list-disc gap-1 pl-5 text-sm text-soft marker:text-soft">
				{#each report.unknown as line (line)}<li class="wrap-anywhere">{line}</li>{/each}
			</ul>
		</section>

		{#if report.holes && report.holes.length > 0}
			<section class="mt-7" aria-labelledby="list">
				<div class="break-after-avoid">
					<h2 id="list" class="section-title">{text.list.title}</h2>
					<p class="mt-1 mb-3 text-sm text-soft">{text.list.about}</p>
				</div>
				<div class="card overflow-hidden">
					<table class="w-full sm:table-fixed text-left text-sm">
						<thead class="text-soft max-sm:sr-only">
							<tr class="border-b border-line">
								<th class="w-[23%] px-5 py-2.5 font-medium sm:px-6" scope="col">{text.list.id}</th>
								<th class="w-[21%] px-3 py-2.5 font-medium" scope="col">{text.list.score}</th>
								<th class="w-[22%] px-3 py-2.5 font-medium" scope="col">{text.list.packages}</th>
								<th class="px-5 py-2.5 font-medium sm:px-6" scope="col">{text.list.systems}</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-line">
							{#each report.holes as hole (hole.id)}
								{const { label, level } = $derived(severity(hole.score))}
								<tr class="break-inside-avoid align-top max-sm:block max-sm:px-5 max-sm:py-3">
									<th class="font-medium whitespace-nowrap tabular-nums max-sm:block sm:px-6 sm:py-2" scope="row">
										<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external address -->
										<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={hole.url} target="_blank" rel="noopener noreferrer">{hole.id}</a>
									</th>
									<td class="max-sm:my-1.5 max-sm:block sm:px-3 sm:py-1.5">
										<span class="flex flex-wrap items-center gap-1">
											<span class="rounded-full {level === 'unknown' ? '' : 'px-2.5'} py-0.5 font-medium whitespace-nowrap tabular-nums {levels[level]}">{hole.score === null ? '' : `${scoreText(hole.score)} `}{label}</span>
											{#if hole.exploited}<span class="inline-flex items-center gap-1 rounded-full bg-bad-bg px-2.5 py-0.5 font-medium whitespace-nowrap text-bad"><Flame size={14} aria-hidden="true" />{text.list.exploited}</span>{/if}
										</span>
									</td>
									<td class="wrap-anywhere max-sm:block sm:px-3 sm:py-2">{hole.packages.join(', ')}</td>
									<td class="text-soft wrap-anywhere max-sm:block sm:px-6 sm:py-2">{hole.systems.join(', ')}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{/if}

		<p class="mt-7 border-t border-line pt-3 text-sm text-soft">{text.madeWith(version?.now ?? '')}</p>
	</div>
{/if}
