<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { resolve } from '$app/paths';
	import { locale, t } from '#lib/i18n/index.ts';
	import { BACKUP_DAYS, backupReason, backupText, byBackupUrgency } from '#lib/backups.ts';
	import BackupBar from '#lib/components/BackupBar.svelte';
	import BackupDays from '#lib/components/BackupDays.svelte';
	import BackupTimeline from '#lib/components/BackupTimeline.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceMark from '#lib/components/ServiceMark.svelte';
	import ServiceRing from '#lib/components/ServiceRing.svelte';
	import StatusPill from '#lib/components/StatusPill.svelte';
	import UpdateSnapshots from '#lib/components/UpdateSnapshots.svelte';
	import { formatMoment } from '#lib/format.ts';
	import type { BackupInfo, Service } from '#lib/types.ts';
	import type { PageProps } from './$types';

	type Row = { service: Service; info: BackupInfo };

	let { data }: PageProps = $props();
	const text = t().backups;
	const home = $derived(data.home.ok ? data.home.value : null);
	const rows = $derived<Row[]>(
		(home?.services ?? [])
			.flatMap((service) => {
				const info = home?.backups[service.vmid];
				return info ? [{ service, info }] : [];
			})
			.sort((a, b) => byBackupUrgency(a.info, b.info))
	);
	const wanted = $derived(rows.filter(({ info }) => !info.exempt));
	const exempt = $derived(rows.filter(({ info }) => info.exempt));
	const troubled = $derived(wanted.filter(({ info }) => info.tone === 'bad' || info.tone === 'warn'));
	const unclear = $derived(wanted.filter(({ info }) => info.tone === 'unknown' && !info.newUntil));
	const fresh = $derived(wanted.filter(({ info }) => info.newUntil));
	// In the order of the names, so that a service is easy to find.
	const good = $derived(wanted.filter(({ info }) => info.tone === 'good').sort((a, b) => a.service.title.localeCompare(b.service.title, locale())));
	const newest = $derived(Math.max(0, ...wanted.map(({ info }) => info.lastSuccess ?? 0)));
	const failedJobs = $derived(home?.failedJobs ?? []);

	const looks = {
		bad: { icon: X, css: 'text-bad', color: 'var(--bad)' },
		warn: { icon: Warn, css: 'text-warn', color: 'var(--warn-fill)' },
		unknown: { icon: Help, css: 'text-soft', color: 'var(--ink-soft)' },
		good: { icon: Check, css: 'text-good', color: 'var(--good)' }
	};
	const state = $derived.by(() => {
		if (troubled.length > 0) {
			const bad = failedJobs.length > 0 || troubled.some(({ info }) => info.tone === 'bad');
			return { ...looks[bad ? 'bad' : 'warn'], title: text.headline.troubled(troubled.length) };
		}
		if (failedJobs.length > 0) return { ...looks.bad, title: text.headline.jobFailed };
		if (wanted.length === 0) return { ...looks.unknown, title: text.headline.nothing };
		if (unclear.length > 0) return { ...looks.unknown, title: text.headline.unclear(unclear.length) };
		if (fresh.length > 0) return { ...looks.unknown, title: text.headline.new(fresh.length) };
		return { ...looks.good, title: text.headline.good };
	});

	const unsure = ({ service, info }: Row) =>
		(info.tone === 'unknown' && !info.newUntil) || service.status === 'unknown' || (home?.unreadableHosts.includes(service.node) ?? false);
	const timeline = $derived(
		wanted.map((row) => ({ vmid: row.service.vmid, title: row.service.title, tries: data.recent.tries[row.service.vmid] ?? [], unsure: unsure(row) }))
	);
</script>

<svelte:head><title>{text.title} · Undryx Server</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
{:else if home}
	<div>
		<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>

		<section class="card lit mt-5 p-5 sm:p-6" aria-label={text.status} style:--glow={state.color}>
			<div class="flex items-center gap-5 sm:gap-6">
				{#if wanted.length > 0}<ServiceRing tones={wanted.map(({ info }) => info.tone)} label={t().overview.ring.saved} />{/if}
				<div>
					<h2 class="flex items-center gap-2 text-xl font-semibold tracking-tight text-balance sm:text-2xl"><state.icon size={24} class="shrink-0 {state.css} max-sm:hidden" aria-hidden="true" />{state.title}</h2>
					{#if newest > 0}<p class="mt-0.5 text-soft">{text.newest(formatMoment(newest))}</p>{/if}
				</div>
			</div>
			{#if wanted.length > 0}<BackupTimeline rows={timeline} failedJobs={data.recent.failedJobs} />{/if}
		</section>

		{#each failedJobs as job (job.node)}
			<section class="card mt-3 p-5" role="alert">
				<h2 class="flex gap-2 font-semibold"><X size={22} class="shrink-0 text-bad" aria-hidden="true" />{text.job.title(job.node)}</h2>
				<p class="mt-1">{text.job.text(formatMoment(job.at), backupReason(job.error))}</p>
				<details class="mt-1 text-sm text-soft">
					<summary class="fold py-1">{t().general.original}</summary>
					<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{job.error}</p>
				</details>
			</section>
		{/each}
		{#if home.unreadableHosts.length > 0}
			<p class="mt-4">{text.unreadable(home.unreadableHosts.join(', '))}</p>
		{/if}

		{#if troubled.length > 0}{@render group('troubled', text.groups.troubled, troubled)}{/if}
		{#if unclear.length > 0}{@render group('unclear', text.groups.unclear, unclear)}{/if}
		{#if fresh.length > 0}{@render group('new', text.groups.new, fresh)}{/if}
		{#if good.length > 0}{@render group('good', text.groups.good, good)}{/if}

		{#if wanted.length > 0}
			<p class="mt-2 flex flex-wrap gap-x-4 px-1 text-sm text-soft">
				<span>{text.legend.label}</span>
				<span class="flex items-center gap-1.5"><BackupBar ok={true} />{text.legend.ok}</span>
				<span class="flex items-center gap-1.5"><BackupBar ok={false} />{text.legend.failed}</span>
				<span class="flex items-center gap-1.5"><BackupBar ok={null} />{text.legend.none}</span>
			</p>
		{/if}

		{#if exempt.length > 0}
			<section class="mt-8" aria-labelledby="exempt">
				<h2 id="exempt" class="section-title mb-3">{text.groups.exempt}</h2>
				<ul class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
					{#each exempt as { service, info } (service.vmid)}
						<li>
							<a class="card flex items-center gap-3 px-4 py-3 transition-colors hover:border-soft/50" href={resolve('/(app)/dienst/[vmid=vmid]#backups', { vmid: String(service.vmid) })}>
								<ServiceMark icon={service.icon} logo={service.logo} size={22} />
								<span class="min-w-0 flex-1">
									<span class="block font-medium wrap-anywhere">{service.title}</span>
									{#if info.lastSuccess !== null}<span class="block text-sm text-soft">{text.lastBackup(formatMoment(info.lastSuccess))}</span>{/if}
								</span>
								<ChevronRight size={18} class="shrink-0 text-soft" aria-hidden="true" />
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if data.updateSnapshots.list.length > 0}<UpdateSnapshots snapshots={data.updateSnapshots.list} days={data.updateSnapshots.days} />{/if}

		<details class="card group mt-8">
			<summary class="flex min-h-14 items-center justify-between gap-3 px-4 sm:px-5">
				<span class="font-medium">{text.knows.title}</span>
				<ChevronDown size={20} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<ul class="grid list-disc gap-1 border-t border-line py-4 pr-4 pl-9 text-sm text-soft sm:pr-5 sm:pl-10">
				<li>{text.knows.limit.before(home.backupDays)}<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen')}>{text.knows.limit.link}</a>{text.knows.limit.after}</li>
				{#each text.knows.lines as line (line)}<li>{line}</li>{/each}
			</ul>
		</details>
	</div>
{/if}

{#snippet group(id: string, title: string, entries: Row[])}
	<section class="mt-8" aria-labelledby={id}>
		<div class="mb-3 flex items-baseline justify-between gap-3">
			<h2 {id} class="section-title">{title}</h2>
			<p class="text-sm text-soft">{text.lastDays(BACKUP_DAYS)}</p>
		</div>
		<ul class="card divide-y divide-line overflow-hidden">
			{#each entries as row (row.service.vmid)}
				{const { service, info } = $derived(row)}
				{const calm = $derived(info.tone === 'good')}
				<li>
					<a class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken/50 sm:px-5" href={resolve('/(app)/dienst/[vmid=vmid]#backups', { vmid: String(service.vmid) })}>
						<ServiceMark icon={service.icon} logo={service.logo} size={22} />
						<span class="min-w-0 flex-1">
							<span class="flex flex-wrap items-center gap-x-4 gap-y-0.5">
								<span class="min-w-0 flex-1 font-medium wrap-anywhere">{service.title}</span>
								<span class="order-last basis-full sm:order-none sm:basis-auto"><BackupDays tries={data.recent.tries[service.vmid] ?? []} unsure={unsure(row)} /></span>
								<span class="flex justify-end sm:w-36">
									{#if info.running}
										<span class="flex items-center gap-1.5 text-sm text-soft"><Loader size={14} class="animate-spin" aria-hidden="true" />{text.running}</span>
									{:else if calm}
										<span class="text-sm text-soft">{formatMoment(info.lastSuccess ?? 0)}</span>
									{:else}
										<StatusPill tone={info.tone} label={info.label} />
									{/if}
								</span>
							</span>
							{#if !calm}
								<span class="mt-0.5 block text-sm">{info.last && !info.last.ok ? backupReason(info.last.error ?? '') : backupText(info)}</span>
								{#if info.last && !info.last.ok}
									<span class="block text-sm text-soft">{text.lastTry(formatMoment(info.last.at))}{info.lastSuccess === null ? '' : `, ${text.workedBefore(formatMoment(info.lastSuccess))}`}</span>
								{/if}
							{/if}
						</span>
						<ChevronRight size={18} class="shrink-0 text-soft" aria-hidden="true" />
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/snippet}
