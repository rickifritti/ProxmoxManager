<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import BackupState from '#lib/components/BackupState.svelte';
	import ContainerLog from '#lib/components/ContainerLog.svelte';
	import NetworkCharts from '#lib/components/NetworkCharts.svelte';
	import RangeTabs from '#lib/components/RangeTabs.svelte';
	import UpdatePanel from '#lib/components/UpdatePanel.svelte';
	import UsageCharts from '#lib/components/UsageCharts.svelte';
	import Meter from '#lib/components/Meter.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceIcon from '#lib/components/ServiceIcon.svelte';
	import PowerIcon from '#lib/components/PowerIcon.svelte';
	import ServiceState from '#lib/components/ServiceState.svelte';
	import TaskRow from '#lib/components/TaskRow.svelte';
	import { getControl } from '#lib/control.svelte.ts';
	import { lockText } from '#lib/tasks.ts';
	import { formatBytes, formatDate, formatDuration, guestKind, share } from '#lib/format.ts';
	import { iconLabels } from '#lib/icon-names.ts';
	import { keepValues } from '#lib/forms.ts';
	import { noUpdateReason } from '#lib/updates.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const control = getControl();

	const icons = Object.entries(iconLabels);
	const history = $derived(data.found && data.details.history.ok ? data.details.history.value : []);
</script>

<svelte:head><title>{data.found ? data.service.title : 'Keine Verbindung'} · ProxmoxManager</title></svelte:head>

<div>
<a href={resolve('/(app)')} class="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-soft hover:bg-sunken">
	<ArrowLeft size={18} aria-hidden="true" />Übersicht
</a>

{#if !data.found}
	<ProblemCard problem={data.problem} large />
{:else}
	{const { service, details } = $derived(data)}
	<div>
		<header class="flex flex-wrap items-center gap-4">
			<div class="rounded-2xl bg-card border border-line p-4"><ServiceIcon name={service.icon} size={30} /></div>
			<div class="min-w-0 flex-1">
				<h1 class="text-3xl font-semibold tracking-tight wrap-anywhere">{service.title}</h1>
				<p class="text-sm text-soft">{guestKind(service.type)} {service.vmid} · <a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/host/[node=node]', { node: service.node })}>{service.node}</a></p>
			</div>
			{#if service.link}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- external address -->
				<a class="btn btn-main w-full sm:w-auto" href={service.link} target="_blank" rel="noopener noreferrer">
					Öffnen <ExternalLink size={18} aria-hidden="true" />
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
		</header>

		<section class="card mt-6 p-5 sm:p-6">
			<h2 class="section-title">Zustand</h2>
			<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
				<ServiceState {service} />
				{#if service.uptime !== null}
					<span class="text-soft">
						{service.uptime < 120 ? 'gerade gestartet' : `seit ${formatDuration(service.uptime)}`}
					</span>
				{/if}
				{#if service.lock}<span class="text-soft">{lockText(service.lock)}</span>{/if}
			</div>
			{#if !data.nodeOnline}
				<p class="mt-3 flex gap-2"><Warn size={20} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />Host {service.node} ist offline. Deshalb ist der Zustand unbekannt.</p>
			{/if}
			{#each data.items as item (item.id)}
				<p class="mt-3 flex gap-2">
					<Warn size={20} class="mt-0.5 shrink-0 {item.tone === 'bad' ? 'text-bad' : 'text-warn'}" aria-hidden="true" />{item.text}
				</p>
			{/each}
			{#if service.isOwn}
				<p class="mt-4 text-soft">In diesem Container läuft die App selbst. Stoppen und Neustarten geht deshalb nur in Proxmox.</p>
			{:else if service.updating}
				<p class="mt-4 text-soft">Bis das Update fertig ist, lässt sich der Dienst nicht steuern.</p>
			{:else if service.actions.length > 0 || service.busy || control.pending[service.vmid]}
				<div class="mt-4 grid gap-2 sm:flex" role="group" aria-label="Aktionen">
					{#each service.actions as action (action)}
						<button
							class="btn {action === 'start' ? 'btn-main' : ''} {action === 'stop' ? 'bg-transparent text-bad' : ''}"
							disabled={Boolean(control.pending[service.vmid])}
							onclick={() => control.run(service, action)}
						>
							<PowerIcon {action} />{t().services.power[action].label}{action === 'stop' ? ' …' : ''}
						</button>
					{/each}
				</div>
			{/if}
			{#if service.status === 'running'}
				<div class="mt-5 grid gap-5 sm:grid-cols-3">
					<Meter label="CPU" value={service.cpu} detail="{service.cores ?? '?'} {service.cores === 1 ? 'Kern' : 'Kerne'}" />
					<Meter label="RAM" value={share(service.mem, service.maxMem)} detail="{formatBytes(service.mem)} von {formatBytes(service.maxMem)}" />
					<Meter
						label="Platte"
						value={share(service.disk, service.maxDisk)}
						detail={service.disk === null ? `${formatBytes(service.maxDisk)} groß. Den Füllstand kennt nur die VM selbst.` : `${formatBytes(service.disk)} von ${formatBytes(service.maxDisk)}`}
						warnAt={0.9}
						badAt={0.97}
					/>
				</div>
			{/if}
			{#if data.tech}
				<dl class="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t border-line pt-4 text-sm">
					<dt class="text-soft">Name in Proxmox</dt><dd class="wrap-anywhere">{service.name}</dd>
					{#if details.config.ok}
						{const config = $derived(details.config.value)}
						<dt class="text-soft">Startet automatisch</dt><dd>{config.autostart ? 'Ja' : 'Nein'}</dd>
						<dt class="text-soft">System</dt><dd>{config.osType ?? 'unbekannt'}</dd>
						{#if config.unprivileged !== null}<dt class="text-soft">Unprivilegiert</dt><dd>{config.unprivileged ? 'Ja' : 'Nein'}</dd>{/if}
					{/if}
					{#if service.tags.length > 0}<dt class="text-soft">Tags</dt><dd class="wrap-anywhere">{service.tags.join(', ')}</dd>{/if}
				</dl>
			{/if}
		</section>

		{#if data.update}
			<UpdatePanel {service} update={data.update} message={form && 'updateMessage' in form ? (form.updateMessage ?? null) : null} csrf={data.csrf} />
		{:else if noUpdateReason(service)}
			<section class="card mt-4 p-5 sm:p-6" id="update">
				<h2 class="section-title">Update</h2>
				<p class="mt-3">{noUpdateReason(service)}</p>
				{#if service.type === 'lxc' && !service.isOwn}
					<p class="mt-1 text-soft">Stammt er aus den Community Scripts, ergänze das Tag in Proxmox. Sonst aktualisierst du ihn in seiner Konsole.</p>
				{/if}
			</section>
		{/if}

		{#if service.type === 'lxc' && !service.isOwn}
			{#key service.vmid}<ContainerLog vmid={service.vmid} running={service.status === 'running'} />{/key}
		{/if}

		<section class="card mt-4 p-5 sm:p-6">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<h2 class="section-title">Verlauf</h2>
				<RangeTabs range={data.range} />
			</div>
			<div class="mt-4 grid gap-6">
				{#if details.history.ok}
					<UsageCharts {history} maxMem={service.maxMem} range={data.range} />
				{:else}
					<ProblemCard problem={details.history.problem} />
				{/if}
			</div>
		</section>

		<section class="card mt-4 p-5 sm:p-6">
			<div class="flex flex-wrap items-baseline justify-between gap-x-4">
				<h2 class="section-title">Netzwerk</h2>
				<a class="-my-2.5 inline-flex min-h-11 items-center text-sm text-soft underline underline-offset-4 hover:text-ink" href={resolve('/(app)/netzwerk')}>Alle Netze ansehen</a>
			</div>
			{#if !details.config.ok}
				<div class="mt-3"><ProblemCard problem={details.config.problem} /></div>
			{:else}
				{const live = $derived(details.interfaces.ok ? details.interfaces.value : [])}
				{#each details.config.value.nets as net (net.name)}
					{const now = $derived(live.find((entry) => entry.name === net.name || (net.mac !== null && entry.mac === net.mac)))}
					<div class="mt-4 border-line not-first-of-type:border-t not-first-of-type:pt-4">
						<h3 class="font-medium">{net.name}{net.connected ? '' : ' (getrennt)'}</h3>
						<dl class="mt-1.5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
							<dt class="text-soft">IP-Adresse</dt>
							<dd class="wrap-anywhere">
								{#each now?.addresses ?? [] as address (address)}
									<span class="block font-mono text-[0.9375rem]">{address}</span>
								{:else}
									{#if service.type === 'qemu'}
										<span class="text-soft">Die kennt nur die VM selbst</span>
									{:else if net.ip && !['dhcp', 'manual'].includes(net.ip)}
										<span class="font-mono text-[0.9375rem]">{net.ip}</span>
									{:else}
										<span class="text-soft">{service.status === 'running' ? 'Keine' : 'Keine, solange der Dienst aus ist'}</span>
									{/if}
								{/each}
							</dd>
							{#if net.ip}
								<dt class="text-soft">Vergabe</dt>
								<dd>{net.ip === 'dhcp' ? 'Automatisch (DHCP)' : net.ip === 'manual' ? 'Im Container selbst' : 'Fest'}</dd>
							{/if}
							{#if net.gateway}<dt class="text-soft">Gateway</dt><dd class="font-mono text-[0.9375rem]">{net.gateway}</dd>{/if}
							<dt class="text-soft">MAC-Adresse</dt><dd class="font-mono text-[0.9375rem] wrap-anywhere">{net.mac ?? 'unbekannt'}</dd>
							<dt class="text-soft">Bridge</dt><dd>{net.bridge ?? 'Keine'}</dd>
							<dt class="text-soft">VLAN</dt><dd>{net.vlan ?? 'Keins'}</dd>
							<dt class="text-soft">Firewall</dt><dd>{net.firewall ? 'An dieser Schnittstelle an' : 'An dieser Schnittstelle aus'}</dd>
							{#if net.rate !== null}<dt class="text-soft">Begrenzung</dt><dd>{net.rate} MB/s</dd>{/if}
						</dl>
					</div>
				{:else}
					<p class="mt-3 text-soft">Dieser Dienst hat keine Netzwerkschnittstelle.</p>
				{/each}
			{/if}
			{#if details.history.ok}
				<div class="mt-6 grid gap-6"><NetworkCharts {history} range={data.range} /></div>
			{/if}
		</section>

		<section class="card mt-4 scroll-mt-20 p-5 sm:p-6" id="backups">
			<h2 class="section-title">Backups und Snapshots</h2>
			<BackupState info={data.backup} snapshot={details.snapshots.ok ? (details.snapshots.value[0] ?? null) : undefined} />
			{#if !details.inBackupJob.ok}
				<p class="mt-3">Ob ein Backup-Auftrag besteht, ist gerade unbekannt.</p>
			{:else if details.inBackupJob.value}
				<p class="mt-3 text-soft">Ein Backup-Auftrag schließt diesen Dienst ein.</p>
			{:else if data.backup.exempt}
				<p class="mt-3 text-soft">Kein Backup-Auftrag schließt diesen Dienst ein.</p>
			{:else}
				<p class="mt-3 flex gap-2">
					<Warn size={20} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />Kein Backup-Auftrag schließt diesen Dienst ein.
				</p>
			{/if}
			{#if details.config.ok && details.config.value.bindMounts.length > 0}
				<p class="mt-3 text-sm text-soft">
					Nicht im Backup, weil vom Host eingebunden:
					<span class="font-mono wrap-anywhere">{details.config.value.bindMounts.join(', ')}</span>
				</p>
			{/if}
			{#if !details.snapshots.ok}
				<div class="mt-5"><ProblemCard problem={details.snapshots.problem} /></div>
			{:else if details.snapshots.value.length > 0}
				<h3 class="mt-5 font-medium">Alle Snapshots</h3>
				<ul class="mt-1 divide-y divide-line">
					{#each details.snapshots.value as snapshot (snapshot.name)}
						<li class="py-2.5">
							<p class="font-medium wrap-anywhere">{snapshot.name}</p>
							<p class="text-sm text-soft wrap-anywhere">{formatDate(snapshot.createdAt)}{snapshot.description ? ` · ${snapshot.description}` : ''}</p>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		{#if data.tasks.length > 0}
			<section class="card mt-4 overflow-hidden">
				<h2 class="section-title px-5 pt-5 pb-2 sm:px-6">Letzte Aufgaben</h2>
				<ul class="divide-y divide-line">
					{#each data.tasks as task (task.upid)}<TaskRow tasks={[task]} results={data.taskResults} services={data.services} here={data.service.vmid} dated tech={data.tech} />{/each}
				</ul>
			</section>
		{/if}

		<details class="card group mt-4">
			<summary class="section-title flex min-h-16 list-none items-center justify-between px-5 sm:px-6 [&::-webkit-details-marker]:hidden">
				Dienst anpassen
				<ChevronDown size={20} class="text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<div class="px-5 pb-6 sm:px-6">
			<form method="POST" action="?/settings" class="grid gap-4" {@attach fromAction(enhance, () => keepValues)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<label class="grid gap-1.5">
					<span class="font-medium">Name</span>
					<input class="field" name="displayName" maxlength="60" placeholder={service.name} defaultValue={data.settings?.displayName ?? ''} />
				</label>
				<label class="grid gap-1.5">
					<span class="font-medium">Link</span>
					<input class="field" name="link" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="500" placeholder="http://192.168.1.20:8096" defaultValue={data.settings?.link ?? ''} />
				</label>
				{#if data.update}
					<div class="grid gap-1.5">
						<label class="font-medium" for="checkUrl">Adresse für den Funktionscheck</label>
						<input id="checkUrl" aria-describedby="checkUrl-hint" class="field" name="checkUrl" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="500" placeholder={data.update.checkUrl ?? 'http://192.168.1.20:8096'} defaultValue={data.settings?.checkUrl ?? ''} />
						<p id="checkUrl-hint" class="text-sm text-soft">Nach einem Update prüft die App, ob hier jemand antwortet. Leer heißt: der Link von oben.</p>
					</div>
				{/if}
				<fieldset>
					<legend class="mb-1.5 font-medium">Icon</legend>
					<div class="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1">
						{#each icons as [name, label] (name)}
							<label class="grid h-11 place-items-center rounded-xl text-soft hover:bg-sunken has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-2" title={label}>
								<input class="sr-only" type="radio" name="icon" value={name} defaultChecked={service.icon === name} aria-label={label} />
								<ServiceIcon {name} size={20} />
							</label>
						{/each}
					</div>
				</fieldset>
				<label class="flex min-h-11 items-center gap-3">
					<input class="size-6 shrink-0 accent-accent" type="checkbox" name="favorite" defaultChecked={service.favorite} />
					<span>Favorit, steht auf der Startseite oben</span>
				</label>
				<label class="flex min-h-11 items-center gap-3">
					<input class="size-6 shrink-0 accent-accent" type="checkbox" name="mayBeOff" defaultChecked={service.mayBeOff} />
					<span>Darf aus sein, dann nicht als Problem melden</span>
				</label>
				<label class="flex min-h-11 items-center gap-3">
					<input class="size-6 shrink-0 accent-accent" type="checkbox" name="noBackup" defaultChecked={data.settings?.noBackup ?? false} />
					<span>Braucht kein Backup, dann nicht als Problem melden</span>
				</label>
				<div class="flex flex-wrap items-center gap-3">
					<button class="btn btn-main">Speichern</button>
					<p role="status">
						{#if form && 'message' in form}<span class="text-bad">{form.message}</span>{:else if form}Gespeichert.{/if}
					</p>
				</div>
			</form>
			</div>
		</details>
	</div>
{/if}
</div>
