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
	import OwnPackages from '#lib/components/OwnPackages.svelte';
	import NetworkCharts from '#lib/components/NetworkCharts.svelte';
	import RangeTabs from '#lib/components/RangeTabs.svelte';
	import UpdatePanel from '#lib/components/UpdatePanel.svelte';
	import UsageCharts from '#lib/components/UsageCharts.svelte';
	import Gauge from '#lib/components/Gauge.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceMark from '#lib/components/ServiceMark.svelte';
	import PowerIcon from '#lib/components/PowerIcon.svelte';
	import ServiceState from '#lib/components/ServiceState.svelte';
	import TaskRow from '#lib/components/TaskRow.svelte';
	import { snapshotNote } from '#lib/backups.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import { lockText } from '#lib/tasks.ts';
	import { formatBytes, formatDate, formatDuration, guestKind, share } from '#lib/format.ts';
	import { iconNames } from '#lib/icon-names.ts';
	import { keepValues } from '#lib/forms.ts';
	import { noUpdateReason } from '#lib/updates.ts';
	import type { Service, Tone } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const control = getControl();

	const text = t().service;
	const { net: names, backups, customize } = text;
	const { usedOf } = t().storage;
	const history = $derived(data.found && data.details.history.ok ? data.details.history.value : []);
	const lights: Record<Tone, string> = { good: 'var(--good)', warn: 'var(--warn-fill)', bad: 'var(--bad)', unknown: 'var(--ink-soft)', off: 'var(--ink-soft)' };
	/** Like everywhere, something that is happening is yellow. */
	const lightOf = (service: Service) => (service.busy || service.updating || control.pending[service.vmid] ? 'var(--warn-fill)' : lights[service.tone]);
</script>

<svelte:head><title>{data.found ? data.service.title : t().general.noConnection} · ProxmoxManager</title></svelte:head>

<div>
<a href={resolve('/(app)')} class="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-soft hover:bg-sunken">
	<ArrowLeft size={18} aria-hidden="true" />{t().menu.overview}
</a>

{#if !data.found}
	<ProblemCard problem={data.problem} large />
{:else}
	{const { service, details } = $derived(data)}
	{const down = $derived(service.tone === 'bad')}
	<!-- Nobody answers behind the link while the service is off. Then starting it is the main thing. -->
	{const startable = $derived(service.actions.includes('start'))}
	{const changing = $derived(service.updating !== null || service.busy !== null || Boolean(control.pending[service.vmid]))}
	{const acting = $derived(!service.isOwn && !service.updating && (service.actions.length > 0 || service.busy !== null || Boolean(control.pending[service.vmid])))}
	<div class="grid grid-cols-1 gap-4">
		<section class="card lit" aria-label={text.state} style:--glow={lightOf(service)}>
			<div class="p-5 sm:p-6">
				<header class="flex flex-wrap items-center gap-4">
					<div class="mark-tile size-16 {down ? 'down' : ''}"><ServiceMark icon={service.icon} logo={service.logo} size={34} {down} /></div>
					<div class="min-w-0 flex-1">
						<h1 class="text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl">{service.title}</h1>
						<div class="flex flex-wrap items-center gap-x-2">
							<ServiceState {service} />
							<!-- Next to "is being updated", the running time of the container would look like that of the update. -->
							{#if service.uptime !== null && !changing}<span class="text-sm text-soft">{service.uptime < 120 ? text.justStarted : text.since(formatDuration(service.uptime))}</span>{/if}
							{#if service.lock}<span class="text-sm text-soft">{lockText(service.lock)}</span>{/if}
						</div>
					</div>
					<p class="text-sm text-soft max-sm:w-full sm:text-right">{guestKind(service.type)} {service.vmid}<span class="px-1 sm:hidden">·</span><br class="max-sm:hidden" /><a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/host/[node=node]', { node: service.node })}>{service.node}</a></p>
					{#if service.link && !startable}{@render open(service.link, `w-full sm:ml-2 sm:w-auto ${data.nodeOnline ? 'btn-main' : ''}`)}{/if}
				</header>
				{#if !data.nodeOnline}
					<p class="mt-4 flex gap-2"><Warn size={20} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />{text.hostOffline(service.node)} {t().host.offlineHint}</p>
				{/if}
				{#each data.items as item (item.id)}
					<p class="mt-4 flex gap-2">
						<Warn size={20} class="mt-0.5 shrink-0 {item.tone === 'bad' ? 'text-bad' : 'text-warn'}" aria-hidden="true" />{item.text}
					</p>
				{/each}
				{#if service.status === 'running'}
					<div class="mt-6 grid gap-x-1 gap-y-5 sm:grid-cols-3 sm:gap-x-6 {service.disk === null ? 'grid-cols-2' : 'grid-cols-3'}">
						<Gauge label={text.cpu} value={service.cpu} detail={text.cores(service.cores)} />
						<Gauge label={text.ram} value={share(service.mem, service.maxMem)} detail={usedOf(formatBytes(service.mem), formatBytes(service.maxMem))} />
						{#if service.disk === null}
							<p class="self-center max-sm:col-span-full"><span class="block font-medium">{text.disk}</span><span class="text-sm text-soft">{text.diskOfVm(formatBytes(service.maxDisk))}</span></p>
						{:else}
							<Gauge label={text.disk} value={share(service.disk, service.maxDisk)} detail={usedOf(formatBytes(service.disk), formatBytes(service.maxDisk))} warnAt={0.9} badAt={0.97} />
						{/if}
					</div>
				{/if}
				{#if data.tech}
					<dl class="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t border-line pt-4 text-sm">
						<dt class="text-soft">{text.proxmoxName}</dt><dd class="wrap-anywhere">{service.name}</dd>
						{#if details.config.ok}
							{const config = $derived(details.config.value)}
							<dt class="text-soft">{text.autostart}</dt><dd>{config.autostart ? text.yes : text.no}</dd>
							<dt class="text-soft">{text.system}</dt><dd>{config.osType ?? t().general.unknown}</dd>
							{#if config.unprivileged !== null}<dt class="text-soft">{text.unprivileged}</dt><dd>{config.unprivileged ? text.yes : text.no}</dd>{/if}
						{/if}
						{#if service.tags.length > 0}<dt class="text-soft">{text.tags}</dt><dd class="wrap-anywhere">{service.tags.join(', ')}</dd>{/if}
					</dl>
				{/if}
			</div>
			{#if service.isOwn || service.updating}
				<p class="border-t border-line px-5 py-4 text-soft sm:px-6">{service.isOwn ? text.own : text.updating}</p>
			{:else if acting}
				{const small = $derived(service.actions.length > 2 ? 'max-sm:h-auto max-sm:flex-col max-sm:gap-1.5 max-sm:px-1 max-sm:py-3 max-sm:text-xs' : '')}
				<div class="grid auto-cols-fr grid-flow-col gap-2 border-t border-line px-5 py-4 sm:flex sm:px-6" role="group" aria-label={text.actions}>
					{#each service.actions as action (action)}
						<button
							class="btn {small} {action === 'start' ? 'btn-main' : ''} {action === 'stop' ? 'bg-transparent text-bad' : ''}"
							disabled={Boolean(control.pending[service.vmid])}
							onclick={() => control.run(service, action)}
						>
							<PowerIcon {action} />{t().services.power[action].label}{action === 'stop' ? ' …' : ''}
						</button>
					{/each}
					{#if service.link && startable}{@render open(service.link, '')}{/if}
				</div>
			{/if}
		</section>

		<div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:*:only:col-span-2">
			{#if data.update}
				<UpdatePanel {service} update={data.update} message={form && 'updateMessage' in form ? (form.updateMessage ?? null) : null} remembered={Boolean(form && 'remembered' in form)} csrf={data.csrf} />
			{:else if noUpdateReason(service)}
				<section class="card scroll-mt-20 p-5 sm:p-6" id="update">
					<h2 class="section-title">{text.update}</h2>
					<p class="mt-3">{noUpdateReason(service)}</p>
					{#if service.type === 'lxc' && !service.isOwn}
						<p class="mt-1 text-soft">{text.noTagHint}</p>
					{/if}
					{#if data.ownSystem}<div class="mt-4 border-t border-line pt-4"><OwnPackages os={data.ownSystem} /></div>{/if}
				</section>
			{/if}
			<section class="card scroll-mt-20 p-5 sm:p-6" id="backups">
				<h2 class="section-title">{backups.title}</h2>
				<BackupState info={data.backup} snapshot={details.snapshots.ok ? (details.snapshots.value[0] ?? null) : undefined} />
				{#if details.config.ok && details.config.value.unsavedDisks.length > 0}
					<details class="mt-3 text-sm text-soft">
						<summary class="fold py-1">{backups.unsavedDisks(details.config.value.unsavedDisks.length)}</summary>
						<p class="mt-1">{backups.unsavedWhy} <span class="font-mono wrap-anywhere">{details.config.value.unsavedDisks.join(', ')}</span></p>
					</details>
				{/if}
				{#if !details.inBackupJob.ok}
					<p class="mt-3">{backups.jobUnknown}</p>
				{:else if details.inBackupJob.value}
					<p class="mt-3 text-soft">{backups.inJob}</p>
				{:else if data.backup.exempt}
					<p class="mt-3 text-soft">{backups.notInJob}</p>
				{:else}
					<p class="mt-3 flex gap-2">
						<Warn size={20} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />{backups.notInJob}
					</p>
				{/if}
				{#if details.config.ok && details.config.value.bindMounts.length > 0}
					<p class="mt-3 text-sm text-soft">
						{backups.mounts}
						<span class="font-mono wrap-anywhere">{details.config.value.bindMounts.join(', ')}</span>
					</p>
				{/if}
				{#if !details.snapshots.ok}
					{#if data.nodeOnline}<div class="mt-5"><ProblemCard problem={details.snapshots.problem} /></div>{/if}
				{:else if details.snapshots.value.length > 0}
					<h3 class="mt-5 font-medium">{backups.snapshots}</h3>
					<ul class="mt-1 divide-y divide-line">
						{#each details.snapshots.value as snapshot (snapshot.name)}
							<li class="py-2.5">
								<p class="font-medium wrap-anywhere">{snapshot.name}</p>
								<p class="text-sm text-soft wrap-anywhere">{formatDate(snapshot.createdAt)}{snapshot.description ? ` · ${snapshotNote(snapshot.description)}` : ''}</p>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>

		<!-- All of this comes from the host. While it is offline, the reason above says it once. -->
		{#if data.nodeOnline}
			{#if service.type === 'lxc' && !service.isOwn}
				{#key service.vmid}<ContainerLog vmid={service.vmid} running={service.status === 'running'} />{/key}
			{/if}

			<section class="card p-5 sm:p-6">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h2 class="section-title">{text.history}</h2>
					<RangeTabs range={data.range} />
				</div>
				{#if details.history.ok}
					<div class="mt-4 grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2">
						<UsageCharts {history} maxMem={service.maxMem} range={data.range} />
						<NetworkCharts {history} range={data.range} />
					</div>
				{:else}
					<div class="mt-4"><ProblemCard problem={details.history.problem} /></div>
				{/if}
			</section>
		{/if}

		{#if data.nodeOnline || data.tasks.length > 0}
			<div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:*:only:col-span-2">
				{#if data.nodeOnline}
					<section class="card p-5 sm:p-6">
						<div class="flex flex-wrap items-baseline justify-between gap-x-4">
							<h2 class="section-title">{names.title}</h2>
							<a class="-my-2.5 inline-flex min-h-11 items-center text-sm text-soft underline underline-offset-4 hover:text-ink" href={resolve('/(app)/netzwerk')}>{t().network.showAll}</a>
						</div>
						{#if !details.config.ok}
							<div class="mt-3"><ProblemCard problem={details.config.problem} /></div>
						{:else}
							{const live = $derived(details.interfaces.ok ? details.interfaces.value : [])}
							{#each details.config.value.nets as net, index (net.name)}
								{const now = $derived(live.find((entry) => entry.name === net.name || (net.mac !== null && entry.mac === net.mac)))}
								<div class={index > 0 ? 'mt-4 border-t border-line pt-4' : 'mt-3'}>
									<h3 class="font-medium">{net.connected ? net.name : names.disconnected(net.name)}</h3>
									<dl class="mt-1.5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
										<dt class="text-soft">{names.ip}</dt>
										<dd class="wrap-anywhere">
											{#each now?.addresses ?? [] as address (address)}
												<span class="block font-mono text-[0.9375rem]">{address}</span>
											{:else}
												{#if service.type === 'qemu'}
													<span class="text-soft">{names.ipOfVm}</span>
												{:else if net.ip && !['dhcp', 'manual'].includes(net.ip)}
													<span class="font-mono text-[0.9375rem]">{net.ip}</span>
												{:else}
													<span class="text-soft">{service.status === 'running' ? names.noIp : names.noIpWhileOff}</span>
												{/if}
											{/each}
										</dd>
										{#if net.ip}
											<dt class="text-soft">{names.assigned}</dt>
											<dd>{net.ip === 'dhcp' ? names.dhcp : net.ip === 'manual' ? names.manual : names.fixed}</dd>
										{/if}
										{#if net.gateway}<dt class="text-soft">{names.gateway}</dt><dd class="font-mono text-[0.9375rem]">{net.gateway}</dd>{/if}
										<dt class="text-soft">{names.mac}</dt><dd class="font-mono text-[0.9375rem] wrap-anywhere">{net.mac ?? t().general.unknown}</dd>
										<dt class="text-soft">{names.bridge}</dt><dd>{net.bridge ?? names.noBridge}</dd>
										<dt class="text-soft">{names.vlan}</dt><dd>{net.vlan ?? names.noVlan}</dd>
										<dt class="text-soft">{names.firewall}</dt><dd>{net.firewall ? names.firewallOn : names.firewallOff}</dd>
										{#if net.rate !== null}<dt class="text-soft">{names.limit}</dt><dd>{net.rate} MB/s</dd>{/if}
									</dl>
								</div>
							{:else}
								<p class="mt-3 text-soft">{names.none}</p>
							{/each}
						{/if}
					</section>
				{/if}

				{#if data.tasks.length > 0}
					<section class="card overflow-hidden">
						<h2 class="section-title px-5 pt-5 pb-2 sm:px-6">{text.tasks}</h2>
						<ul class="divide-y divide-line">
							{#each data.tasks as task (task.upid)}<TaskRow tasks={[task]} results={data.taskResults} services={data.services} here={data.service.vmid} dated tech={data.tech} />{/each}
						</ul>
					</section>
				{/if}
			</div>
		{/if}

		<details class="card group">
			<summary class="section-title flex min-h-16 items-center justify-between px-5 sm:px-6">
				{customize.title}
				<ChevronDown size={20} class="text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<div class="px-5 pb-6 sm:px-6">
			<form method="POST" action="?/settings" class="grid gap-4" {@attach fromAction(enhance, () => keepValues)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<label class="grid gap-1.5">
					<span class="font-medium">{customize.name}</span>
					<input class="field" name="displayName" maxlength="60" placeholder={service.name} defaultValue={data.settings?.displayName ?? ''} />
				</label>
				<label class="grid gap-1.5">
					<span class="font-medium">{customize.link}</span>
					<input class="field" name="link" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="500" placeholder="http://192.168.1.20:8096" defaultValue={data.settings?.link ?? ''} />
				</label>
				{#if data.update}
					<div class="grid gap-1.5">
						<label class="font-medium" for="checkUrl">{customize.check}</label>
						<input id="checkUrl" aria-describedby="checkUrl-hint" class="field" name="checkUrl" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="500" placeholder={data.update.checkUrl ?? 'http://192.168.1.20:8096'} defaultValue={data.settings?.checkUrl ?? ''} />
						<p id="checkUrl-hint" class="text-sm text-soft">{customize.checkHint}</p>
					</div>
				{/if}
				<fieldset>
					<legend class="mb-1.5 font-medium">{customize.icon}</legend>
					<div class="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1">
						{#each iconNames as name (name)}
							<label class="grid h-11 place-items-center rounded-xl text-soft hover:bg-sunken has-checked:bg-sunken has-checked:ring-2 has-checked:ring-accent has-focus-visible:outline-2" title={text.icons[name]}>
								<input class="sr-only" type="radio" name="icon" value={name} defaultChecked={service.icon === name} aria-label={text.icons[name]} />
								<ServiceMark icon={name} logo={name === data.guess.icon ? data.guess.logo : null} size={20} />
							</label>
						{/each}
					</div>
				</fieldset>
				<label class="flex min-h-11 items-center justify-between gap-4">
					<span>{customize.favorite}</span>
					<input class="switch" type="checkbox" name="favorite" defaultChecked={service.favorite} />
				</label>
				<label class="flex min-h-11 items-center justify-between gap-4">
					<span>{customize.mayBeOff}</span>
					<input class="switch" type="checkbox" name="mayBeOff" defaultChecked={service.mayBeOff} />
				</label>
				<label class="flex min-h-11 items-center justify-between gap-4">
					<span>{customize.noBackup}</span>
					<input class="switch" type="checkbox" name="noBackup" defaultChecked={data.settings?.noBackup ?? false} />
				</label>
				<div class="flex flex-wrap items-center gap-3">
					<button class="btn btn-main">{customize.save}</button>
					<p role="status">
						{#if form && 'message' in form}<span class="text-bad">{form.message}</span>{:else if form}{customize.saved}{/if}
					</p>
				</div>
			</form>
			</div>
		</details>
	</div>
{/if}
</div>

{#snippet open(link: string, css: string)}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external address -->
	<a class="btn {css}" href={link} target="_blank" rel="noopener noreferrer">{text.open} <ExternalLink size={18} aria-hidden="true" /></a>
{/snippet}
