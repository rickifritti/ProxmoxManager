<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import X from '@lucide/svelte/icons/circle-x';
	import { resolve } from '$app/paths';
	import { backupReason, backupText, byBackupUrgency } from '#lib/backups.ts';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceIcon from '#lib/components/ServiceIcon.svelte';
	import StatusPill from '#lib/components/StatusPill.svelte';
	import UpdateSnapshots from '#lib/components/UpdateSnapshots.svelte';
	import { formatMoment } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const home = $derived(data.home.ok ? data.home.value : null);
	const rows = $derived(
		(home?.services ?? [])
			.flatMap((service) => {
				const info = home?.backups[service.vmid];
				return info ? [{ service, info, snapshot: data.snapshots[service.vmid] }] : [];
			})
			.sort((a, b) => byBackupUrgency(a.info, b.info))
	);
	const wanted = $derived(rows.filter(({ info }) => !info.exempt));
	const good = $derived(wanted.filter(({ info }) => info.tone === 'good').length);
</script>

<svelte:head><title>Backups · ProxmoxManager</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
{:else if home}
	<div class="mx-auto max-w-3xl">
		<h1 class="text-3xl font-semibold tracking-tight">Backups</h1>
		<p class="mt-1 text-soft">
			{good} von {wanted.length} Diensten sind gesichert. Gelb wird es nach {home.backupDays} {home.backupDays === 1 ? 'Tag' : 'Tagen'} ohne Backup.
		</p>

		{#each home.failedJobs as job (job.node)}
			<section class="card mt-6 p-5" role="alert">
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

		<ul class="card mt-6 divide-y divide-line overflow-hidden" aria-label="Dienste">
			{#each rows as { service, info, snapshot } (service.vmid)}
				<li>
					<a class="flex items-center gap-3 px-4 py-3.5 hover:bg-sunken/50 sm:px-5" href={resolve('/(app)/dienst/[vmid=vmid]#backups', { vmid: String(service.vmid) })}>
						<span class="shrink-0 text-soft"><ServiceIcon name={service.icon} size={22} /></span>
						<span class="min-w-0 flex-1">
							<span class="flex flex-wrap items-center justify-between gap-x-3">
								<span class="font-medium wrap-anywhere">{service.title}</span>
								<StatusPill tone={info.tone} label={info.label} />
							</span>
							<span class="block">{backupText(info)}</span>
							{#if info.last && !info.last.ok}
								<span class="block text-soft">{backupReason(info.last.error ?? '')}{info.lastSuccess === null ? '' : ` Zuletzt geklappt: ${formatMoment(info.lastSuccess)}`}</span>
							{/if}
							{#if info.running}<span class="block text-soft">Gerade läuft ein Backup.</span>{/if}
							{#if snapshot?.createdAt}<span class="block text-sm text-soft">Letzter Snapshot: {formatMoment(snapshot.createdAt)}</span>{/if}
						</span>
						<ChevronRight size={18} class="shrink-0 text-soft" aria-hidden="true" />
					</a>
				</li>
			{/each}
		</ul>

		{#if data.updateSnapshots.list.length > 0}<UpdateSnapshots snapshots={data.updateSnapshots.list} days={data.updateSnapshots.days} />{/if}

		<section class="mt-8 text-sm text-soft">
			<h2 class="font-medium text-ink">Was die Ampel nicht weiß</h2>
			<ul class="mt-1 grid list-disc gap-1 pl-5">
				<li>Ob eine Backup-Datei später gelöscht wurde. Die Dateien selbst darf die App mit ihren Rechten nicht sehen.</li>
				<li>Was länger als 90 Tage vor der ersten Nutzung war. Proxmox hebt alte Protokolle nicht ewig auf.</li>
				<li>Ein Snapshot macht die Ampel nicht grün. Er liegt auf derselben Platte wie der Dienst und geht mit ihr verloren.</li>
			</ul>
		</section>
	</div>
{/if}
