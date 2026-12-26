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
	import ServiceIcon from '#lib/components/ServiceIcon.svelte';
	import ServiceRing from '#lib/components/ServiceRing.svelte';
	import StatusPill from '#lib/components/StatusPill.svelte';
	import UpdateSnapshots from '#lib/components/UpdateSnapshots.svelte';
	import { formatMoment } from '#lib/format.ts';
	import type { BackupInfo, Service } from '#lib/types.ts';
	import type { PageProps } from './$types';

	type Row = { service: Service; info: BackupInfo };

	let { data }: PageProps = $props();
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
	const unclear = $derived(wanted.filter(({ info }) => info.tone === 'unknown'));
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
			return { ...looks[bad ? 'bad' : 'warn'], title: troubled.length === 1 ? 'Ein Dienst braucht dich' : `${troubled.length} Dienste brauchen dich` };
		}
		if (failedJobs.length > 0) return { ...looks.bad, title: 'Der letzte Backup-Auftrag ist gescheitert' };
		if (wanted.length === 0) return { ...looks.unknown, title: 'Keine Dienste zu sichern' };
		if (unclear.length > 0) return { ...looks.unknown, title: unclear.length === 1 ? 'Bei einem Dienst ist es unbekannt' : `Bei ${unclear.length} Diensten ist es unbekannt` };
		return { ...looks.good, title: 'Alles gesichert' };
	});

	const unsure = ({ service, info }: Row) =>
		info.tone === 'unknown' || service.status === 'unknown' || (home?.unreadableHosts.includes(service.node) ?? false);
	const timeline = $derived(
		wanted.map((row) => ({ vmid: row.service.vmid, title: row.service.title, tries: data.recent.tries[row.service.vmid] ?? [], unsure: unsure(row) }))
	);
</script>

<svelte:head><title>Backups · ProxmoxManager</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
{:else if home}
	<div>
		<h1 class="text-3xl font-semibold tracking-tight">Backups</h1>

		<section class="card lit mt-5 p-5 sm:p-6" aria-label="Stand" style:--glow={state.color}>
			<div class="flex items-center gap-5 sm:gap-6">
				{#if wanted.length > 0}<ServiceRing tones={wanted.map(({ info }) => info.tone)} label={t().overview.ring.saved} />{/if}
				<div>
					<h2 class="flex items-center gap-2 text-xl font-semibold tracking-tight text-balance sm:text-2xl"><state.icon size={24} class="shrink-0 {state.css} max-sm:hidden" aria-hidden="true" />{state.title}</h2>
					{#if newest > 0}<p class="mt-0.5 text-soft">Letztes Backup {formatMoment(newest)}</p>{/if}
				</div>
			</div>
			{#if wanted.length > 0}<BackupTimeline rows={timeline} failedJobs={data.recent.failedJobs} />{/if}
		</section>

		{#each failedJobs as job (job.node)}
			<section class="card mt-3 p-5" role="alert">
				<h2 class="flex gap-2 font-semibold"><X size={22} class="shrink-0 text-bad" aria-hidden="true" />Der Backup-Auftrag auf {job.node} ist gescheitert</h2>
				<p class="mt-1">{formatMoment(job.at)}: {backupReason(job.error)} Es wurde kein Dienst gesichert.</p>
				<details class="mt-1 text-sm text-soft">
					<summary class="py-1">Originalmeldung</summary>
					<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{job.error}</p>
				</details>
			</section>
		{/each}
		{#if home.unreadableHosts.length > 0}
			<p class="mt-4">Gerade nicht lesbar: die Protokolle von {home.unreadableHosts.join(', ')}. Die Angaben dazu können veraltet sein.</p>
		{/if}

		{#if troubled.length > 0}{@render group('troubled', 'Braucht dich', troubled)}{/if}
		{#if unclear.length > 0}{@render group('unclear', 'Unbekannt', unclear)}{/if}
		{#if good.length > 0}{@render group('good', 'Gesichert', good)}{/if}

		{#if wanted.length > 0}
			<p class="mt-2 flex flex-wrap gap-x-4 px-1 text-sm text-soft">
				<span>Ein Strich pro Tag, rechts ist heute:</span>
				<span class="flex items-center gap-1.5"><BackupBar ok={true} />geklappt</span>
				<span class="flex items-center gap-1.5"><BackupBar ok={false} />fehlgeschlagen</span>
				<span class="flex items-center gap-1.5"><BackupBar ok={null} />kein Backup gefunden</span>
			</p>
		{/if}

		{#if exempt.length > 0}
			<section class="mt-8" aria-labelledby="exempt">
				<h2 id="exempt" class="section-title mb-3">Ohne Backup gewollt</h2>
				<ul class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
					{#each exempt as { service, info } (service.vmid)}
						<li>
							<a class="card flex items-center gap-3 px-4 py-3 transition-colors hover:border-soft/50" href={resolve('/(app)/dienst/[vmid=vmid]#backups', { vmid: String(service.vmid) })}>
								<span class="shrink-0 text-soft"><ServiceIcon name={service.icon} size={22} /></span>
								<span class="min-w-0 flex-1">
									<span class="block font-medium wrap-anywhere">{service.title}</span>
									{#if info.lastSuccess !== null}<span class="block text-sm text-soft">Letztes Backup: {formatMoment(info.lastSuccess)}</span>{/if}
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
			<summary class="flex min-h-14 list-none items-center justify-between gap-3 px-4 sm:px-5 [&::-webkit-details-marker]:hidden">
				<span class="font-medium">Was die Ampel weiß und was nicht</span>
				<ChevronDown size={20} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<ul class="grid list-disc gap-1 border-t border-line py-4 pr-4 pl-9 text-sm text-soft sm:pr-5 sm:pl-10">
				<li>Gelb wird sie nach {home.backupDays === 1 ? 'einem Tag' : `${home.backupDays} Tagen`} ohne Backup. Die Zahl änderst du in den <a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen')}>Einstellungen</a>.</li>
				<li>Ob eine Backup-Datei später gelöscht wurde, weiß sie nicht. Die Dateien selbst darf die App mit ihren Rechten nicht sehen.</li>
				<li>Was länger als 90 Tage vor der ersten Nutzung war, fehlt. Proxmox hebt alte Protokolle nicht ewig auf.</li>
				<li>Ein Snapshot macht sie nicht grün. Er liegt auf derselben Platte wie der Dienst und geht mit ihr verloren.</li>
			</ul>
		</details>
	</div>
{/if}

{#snippet group(id: string, title: string, entries: Row[])}
	<section class="mt-8" aria-labelledby={id}>
		<div class="mb-3 flex items-baseline justify-between gap-3">
			<h2 {id} class="section-title">{title}</h2>
			<p class="text-sm text-soft">Letzte {BACKUP_DAYS} Tage</p>
		</div>
		<ul class="card divide-y divide-line overflow-hidden">
			{#each entries as row (row.service.vmid)}
				{const { service, info } = $derived(row)}
				{const calm = $derived(info.tone === 'good')}
				<li>
					<a class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken/50 sm:px-5" href={resolve('/(app)/dienst/[vmid=vmid]#backups', { vmid: String(service.vmid) })}>
						<span class="shrink-0 text-soft"><ServiceIcon name={service.icon} size={22} /></span>
						<span class="min-w-0 flex-1">
							<span class="flex flex-wrap items-center gap-x-4 gap-y-0.5">
								<span class="min-w-0 flex-1 font-medium wrap-anywhere">{service.title}</span>
								<span class="order-last basis-full sm:order-none sm:basis-auto"><BackupDays tries={data.recent.tries[service.vmid] ?? []} unsure={unsure(row)} /></span>
								<span class="flex justify-end sm:w-36">
									{#if info.running}
										<span class="flex items-center gap-1.5 text-sm text-soft"><Loader size={14} class="animate-spin" aria-hidden="true" />läuft gerade</span>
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
									<span class="block text-sm text-soft">Letzter Versuch: {formatMoment(info.last.at)}{info.lastSuccess === null ? '' : `, zuletzt geklappt: ${formatMoment(info.lastSuccess)}`}</span>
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
