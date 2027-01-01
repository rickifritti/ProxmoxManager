<script lang="ts">
	import Flame from '@lucide/svelte/icons/flame';
	import Printer from '@lucide/svelte/icons/printer';
	import { t } from '#lib/i18n/index.ts';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import { formatDate, formatNumber } from '#lib/format.ts';
	import { buildReport, checkedLately, type HoleCount, type Report } from '#lib/report.ts';
	import { scoreText, severity } from '#lib/security.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = t().report;

	const version = $derived(data.selfUpdate ? { now: data.selfUpdate.version, newer: data.selfUpdate.newer[0]?.version ?? null, checked: checkedLately(data.selfUpdate.checkedAt, data.found ? data.at : 0) } : null);
	const report = $derived(data.found ? buildReport({ ...data, version }) : null);
	const urgent = $derived(report?.findings.filter(({ tone }) => tone === 'bad').length ?? 0);
	/** The browser suggests it as the name of the file. */
	const fileName = $derived(`${text.title} Undryx Server${data.found ? ` ${new Date(data.at * 1000).toLocaleDateString('sv-SE')}` : ''}`);

	const levels = { bad: 'bg-bad-bg text-bad', warn: 'bg-warn-bg text-warn', low: 'bg-sunken text-ink', unknown: 'text-soft' };
	const tones = { bad: 'bg-bad-bg text-bad', warn: 'bg-warn-bg text-warn', good: 'bg-good-bg text-good', unknown: 'bg-sunken text-soft' };

	/** One entry per severity, from critical to unknown */
	const spread = $derived(
		[
			{ score: 9, css: 'bg-bad' },
			{ score: 7, css: 'bg-warn-fill' },
			{ score: 4, css: 'bg-soft' },
			{ score: 0, css: 'bg-soft/50' },
			{ score: null, css: 'border border-soft bg-card' }
		].map(({ score, css }) => {
			const { label } = severity(score);
			return { label, css, count: report?.holes?.filter((hole) => severity(hole.score).label === label).length ?? 0 };
		})
	);
	/** "None" stands here only if the app really knows it. */
	function noHoles({ holesState }: Report): string {
		return { off: text.noHoles.notAsked, checking: text.noHoles.holesChecking, unavailable: text.noHoles.holesUnavailable, partly: text.noHoles.holesPartly, known: text.noHoles.holesNone }[holesState];
	}
</script>

<svelte:head><title>{fileName}</title></svelte:head>

{#snippet badge(tone: keyof typeof tones)}<span class="inline-block rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap {tones[tone]}">{text.tones[tone]}</span>{/snippet}
{#snippet heading(id: string, number: number | null, title: string)}
	<h2 {id} class="mb-3 flex break-after-avoid gap-3 text-lg font-semibold tracking-tight">{#if number !== null}<span class="text-soft tabular-nums">{number}</span>{/if}{title}</h2>
{/snippet}

{#snippet closes(holes: HoleCount)}
	<span class="flex flex-wrap items-center gap-x-2 gap-y-1">
		{#if holes.count > 0}
			<span class="font-medium tabular-nums">{text.systems.count(holes.count)}</span>
			{#if holes.best !== null}
				{const { label, level } = $derived(severity(holes.best))}
				<span class="rounded px-2 py-0.5 font-medium tabular-nums {levels[level]}">{scoreText(holes.best)} {label}</span>
			{/if}
			{#if holes.exploited > 0}<span class="inline-flex items-center gap-1 rounded bg-bad-bg px-2 py-0.5 font-medium text-bad"><Flame size={14} aria-hidden="true" />{text.systems.exploited(holes.exploited)}</span>{/if}
		{:else}
			<span class="text-soft">{text.systems.noHoles}</span>
		{/if}
	</span>
{/snippet}

{#if !data.found}
	<ProblemCard problem={data.problem} large />
{:else if report}
	<div class="mx-auto max-w-4xl print:max-w-none">
		<div class="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 print:hidden">
			<p class="min-w-0 flex-1 basis-72 text-sm text-soft" role="status">{report.checking ? text.checking : `${text.saveHint} ${text.private}`}</p>
			<button class="btn btn-main max-sm:w-full" onclick={() => window.print()}><Printer size={18} aria-hidden="true" />{text.save}</button>
		</div>

		<article class="card px-5 py-6 sm:px-10 sm:py-9 print:border-0 print:p-0">
			<div class="flex items-baseline justify-between gap-4 border-b-2 border-ink pb-2 text-sm">
				<p class="font-semibold">Undryx <span class="text-accent">Server</span></p>
				<p class="font-medium">{text.confidential}</p>
			</div>
			<h1 class="mt-8 text-3xl font-semibold tracking-tight wrap-anywhere sm:text-4xl">{text.title}</h1>
			<dl class="mt-5 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[7rem_1fr]">
				{#each [
					[text.facts.asOf, formatDate(data.at)],
					[text.facts.scope, text.facts.scopeText(report.scope.hosts, report.scope.containers, report.scope.vms)],
					[text.facts.sources, text.facts.sourcesText(report.holes !== null)],
					[text.facts.kind, text.facts.kindText]
				] as [label, value] (label)}
					<dt class="text-soft max-sm:not-first:mt-1.5">{label}</dt>
					<dd>{value}</dd>
				{/each}
			</dl>
			{#if report.checking}<p class="mt-4 hidden text-sm font-medium text-warn print:block">{text.incomplete}</p>{/if}

			<section class="mt-9 break-inside-avoid" aria-labelledby="result">
				{@render heading('result', 1, text.summary.title)}
				<p class="text-xl font-medium">{report.findings.length > 0 ? text.summary.open(report.findings.length, urgent) : text.summary.good}</p>
				<p class="mt-1 text-sm text-soft">{text.summary.limits}</p>
				<h3 class="mt-5 text-sm font-medium">{text.summary.spread}</h3>
				{#if report.holes && report.holes.length > 0}
					<div class="mt-2 flex h-3 gap-0.5" aria-hidden="true">
						{#each spread.filter(({ count }) => count > 0) as { label, css, count } (label)}<span class="min-w-1.5 rounded-xs {css}" style:flex-grow={count}></span>{/each}
					</div>
					<dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
						{#each spread as { label, css, count } (label)}
							<div>
								<dt class="flex items-center gap-1.5 text-sm text-soft"><span class="size-2.5 shrink-0 rounded-xs {css}" aria-hidden="true"></span>{label}</dt>
								<dd class="text-2xl font-semibold tabular-nums">{formatNumber(count)}</dd>
							</div>
						{/each}
					</dl>
				{:else}
					<p class="mt-1 text-sm text-soft first-letter:uppercase">{noHoles(report)}</p>
				{/if}
			</section>

			<section class="mt-9" aria-labelledby="areas">
				{@render heading('areas', 2, text.areas.title)}
				<table class="w-full border-t-2 border-ink text-left text-sm">
					<thead class="text-soft max-sm:sr-only">
						<tr class="border-b border-ink">
							<th class="py-1.5 pr-3 font-medium" scope="col">{text.areas.area}</th>
							<th class="py-1.5 pr-3 font-medium" scope="col">{text.areas.state}</th>
							<th class="py-1.5 pr-3 font-medium" scope="col">{text.areas.rating}</th>
							<th class="py-1.5 font-medium" scope="col">{text.areas.finding}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-line border-b border-line">
						{#each report.areas as area (area.id)}
							<tr class="break-inside-avoid align-top max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:py-2.5">
								<th class="font-medium sm:py-1.5 sm:pr-3" scope="row">{text.areas.names[area.id]}</th>
								<td class="wrap-anywhere first-letter:uppercase max-sm:order-3 sm:py-1.5 sm:pr-3">{area.value}</td>
								<td class="max-sm:order-2 max-sm:text-right sm:py-1.5 sm:pr-3">{@render badge(area.tone)}</td>
								<td class="text-soft whitespace-nowrap tabular-nums max-sm:order-4 max-sm:text-right sm:py-1.5">{area.findings.map(text.number).join(', ')}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</section>

			<section class="mt-9" aria-labelledby="findings">
				{@render heading('findings', 3, text.findings.title)}
				{#if report.findings.length > 0}
					<ol class="divide-y divide-line border-t-2 border-b border-t-ink border-b-line">
						{#each report.findings as finding, index (finding.id)}
							<li class="grid break-inside-avoid gap-x-4 py-3 sm:grid-cols-[3.5rem_1fr_auto]">
								<p class="text-sm font-semibold tabular-nums sm:pt-0.5">{text.number(index + 1)}</p>
								<div class="min-w-0 max-sm:order-3 max-sm:mt-1">
									<h3 class="font-semibold wrap-anywhere">{finding.title}</h3>
									<dl class="mt-1 grid gap-x-4 text-sm sm:grid-cols-[8.5rem_1fr] sm:gap-y-0.5">
										<dt class="text-soft">{text.findings.affected}</dt><dd class="wrap-anywhere">{finding.systems}</dd>
										{#if finding.refs && finding.refs.length > 0}<dt class="text-soft">{text.findings.refs}</dt><dd class="wrap-anywhere">{finding.refs.join(', ')}</dd>{/if}
										<dt class="text-soft">{text.findings.action}</dt><dd class="wrap-anywhere">{finding.action}</dd>
									</dl>
								</div>
								<p class="max-sm:order-2 max-sm:mt-1">{@render badge(finding.tone)}</p>
							</li>
						{/each}
					</ol>
				{:else}
					<p class="text-sm">{text.findings.none}</p>
				{/if}
			</section>

			<section class="mt-9" aria-labelledby="systems">
				{@render heading('systems', 4, text.systems.title)}
				{#if report.systems.length > 0}
					<table class="w-full border-t-2 border-ink text-left text-sm sm:table-fixed">
						<thead class="text-soft max-sm:sr-only">
							<tr class="border-b border-ink">
								<th class="sm:w-[31%] py-1.5 pr-3 font-medium" scope="col">{text.systems.name}</th>
								<th class="sm:w-[36%] py-1.5 pr-3 font-medium" scope="col">{text.systems.waiting}</th>
								<th class="py-1.5 pr-3 font-medium" scope="col">{text.systems.holes}</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-line">
							{#each report.systems as row (row.id)}
								<tr class="break-inside-avoid align-top max-sm:block max-sm:py-2">
									<th class="font-normal max-sm:block sm:pr-3 sm:py-2" scope="row">
										<span class="block font-medium wrap-anywhere">{row.name}</span>
										<span class="text-soft">{text.systems.kinds[row.kind]} · {row.os}</span>
									</th>
									<td class="max-sm:block sm:pr-3 sm:py-2">{text.systems.packages(row.packages, row.securityPackages)}</td>
									<td class="max-sm:mt-1.5 max-sm:block sm:pr-3 sm:py-2">
										{#if row.holes}
											{@render closes(row.holes)}
											{#if row.holes.unknown > 0}<span class="mt-0.5 block text-soft">{text.systems.partly(row.holes.unknown)}</span>{/if}
										{:else}
											<span class="text-soft">{row.checking ? text.systems.checking : data.security === null ? text.systems.notAsked : text.systems.unknown}</span>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{:else}
					<p class="text-sm">{text.systems.none}</p>
				{/if}
				{#if report.current.length > 0}<p class="mt-2 text-sm text-soft">{text.systems.current(report.current.length, report.current.join(', '))}</p>{/if}
				<div class="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2">
					<div class="break-inside-avoid text-sm">
						<h3 class="mb-1.5 text-base font-semibold">{text.apps.title}</h3>
						{#if report.apps.length > 0}
							<ul class="divide-y divide-line border-y border-t-ink border-b-line">
								{#each report.apps as app (app.vmid)}
									<li class="break-inside-avoid py-1.5">
										<p class="flex flex-wrap justify-between gap-x-4"><span class="font-medium wrap-anywhere">{app.name}</span><span class="text-soft tabular-nums">{app.from} → {app.to}</span></p>
										{#if data.appSecurity !== null}
											<div class="mt-0.5">
												{#if app.holes && (app.holes.count > 0 || app.holes.unknown === 0)}
													{@render closes(app.holes)}
													{#if app.holes.unclear > 0}<span class="mt-0.5 block text-soft">{text.apps.unclear(app.holes.unclear)}</span>{/if}
												{:else}
													<span class="text-soft">{app.checking ? text.apps.checking : text.apps.unknown}</span>
												{/if}
											</div>
										{/if}
									</li>
								{/each}
							</ul>
							{#if data.appSecurity === null}<p class="mt-2 text-soft">{text.apps.notAsked}</p>{/if}
						{:else}
							<p class="text-soft">{text.apps.none}</p>
						{/if}
					</div>
					<div class="break-inside-avoid text-sm">
						<h3 class="mb-1.5 text-base font-semibold">{text.backups.title}</h3>
						<ul class="divide-y divide-line border-y border-t-ink border-b-line">
							<li class="py-1.5">{text.backups.good(report.backups.good, report.backups.wanted)}</li>
							{#each report.backups.troubled as { vmid, name, tone, text: state } (vmid)}
								<li class="flex items-start justify-between gap-3 py-1.5"><p class="min-w-0 wrap-anywhere"><span class="font-medium">{name}</span><span class="block text-soft">{state}</span></p>{@render badge(tone)}</li>
							{/each}
						</ul>
						{#if report.backups.new.length > 0}<p class="mt-2 text-soft">{text.backups.new(report.backups.new.join(', '))}</p>{/if}
						{#if report.backups.exempt.length > 0}<p class="mt-2 text-soft">{text.backups.exempt(report.backups.exempt.join(', '))}</p>{/if}
					</div>
				</div>
			</section>

			<section class="mt-9 break-inside-avoid" aria-labelledby="unknown">
				{@render heading('unknown', 5, text.unknown.title)}
				<ul class="grid list-disc gap-1 pl-5 text-sm marker:text-soft">
					{#each report.unknown as line (line)}<li class="wrap-anywhere">{line}</li>{/each}
				</ul>
			</section>
			<p class="mt-9 border-t border-line pt-3 text-sm text-soft">{text.madeWith(version?.now ?? null)}</p>

			{#if report.holes && report.holes.length > 0}
				<section class="mt-9 break-before-page print:mt-0" aria-labelledby="list">
					{@render heading('list', null, text.list.title)}
					<p class="-mt-2 mb-3 text-sm text-soft">{text.list.about}</p>
					<table class="w-full sm:table-fixed text-left text-sm border-t-2 border-ink">
						<thead class="text-soft max-sm:sr-only">
							<tr class="border-b border-ink">
								<th class="w-[23%] py-1.5 pr-3 font-medium" scope="col">{text.list.id}</th>
								<th class="w-[21%] py-1.5 pr-3 font-medium" scope="col">{text.list.score}</th>
								<th class="w-[22%] py-1.5 pr-3 font-medium" scope="col">{text.list.packages}</th>
								<th class="py-1.5 pr-3 font-medium" scope="col">{text.list.systems}</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-line">
							{#each report.holes as hole (hole.id)}
								{const { label, level } = $derived(severity(hole.score))}
								<tr class="break-inside-avoid align-top max-sm:block max-sm:py-2">
									<th class="font-medium whitespace-nowrap tabular-nums max-sm:block sm:pr-3 sm:py-1.5" scope="row">
										<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external address -->
										<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={hole.url} target="_blank" rel="noopener noreferrer">{hole.id}</a>
									</th>
									<td class="max-sm:my-1.5 max-sm:block sm:pr-3 sm:py-1">
										<span class="flex flex-wrap items-center gap-1">
											<span class="rounded {level === 'unknown' ? '' : 'px-2'} py-0.5 font-medium whitespace-nowrap tabular-nums {levels[level]}">{hole.score === null ? '' : `${scoreText(hole.score)} `}{label}</span>
											{#if hole.exploited}<span class="inline-flex items-center gap-1 rounded bg-bad-bg px-2 py-0.5 font-medium whitespace-nowrap text-bad"><Flame size={14} aria-hidden="true" />{text.list.exploited}</span>{/if}
										</span>
									</td>
									<td class="wrap-anywhere max-sm:block sm:pr-3 sm:py-1.5">{hole.packages.join(', ')}</td>
									<td class="text-soft wrap-anywhere max-sm:block sm:pr-3 sm:py-1.5">{hole.systems.join(', ')}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</section>
			{/if}
		</article>
	</div>
{/if}
