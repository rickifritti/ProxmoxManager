<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import { fromAction } from 'svelte/attachments';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { enhance } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import HostUpdates from '#lib/components/HostUpdates.svelte';
	import OwnSystem from '#lib/components/OwnSystem.svelte';
	import BulkRunCard from '#lib/components/BulkRunCard.svelte';
	import Caution from '#lib/components/Caution.svelte';
	import SecurityDetails from '#lib/components/SecurityDetails.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceMark from '#lib/components/ServiceMark.svelte';
	import ServiceRing from '#lib/components/ServiceRing.svelte';
	import { formatMoment } from '#lib/format.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import type { BackupChoice, ScheduleBackup, Service, Tone, UpdateKind } from '#lib/types.ts';
	import { backupChoices, byHandOf, osText, planText } from '#lib/updates.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const text = t().updates;

	const ticked = new SvelteSet<number>();
	/** Only for this run. Services without an entry use their saved default. */
	const picked = new SvelteMap<number, BackupChoice>();
	/** The last choice for all of them. null: they differ. */
	let forAll = $state<ScheduleBackup | null>('service');
	let sending = $state(false);

	const choices = $derived(data.found ? data.choices : {});
	const kind = $derived<UpdateKind>(data.found ? data.kind : 'app');
	const infoOf = (service: Service, of: UpdateKind = kind) => (of === 'os' ? service.os : service.update);
	const services = $derived(data.found ? data.services.filter((service) => infoOf(service)) : []);
	const count = (of: UpdateKind) => (data.found ? data.services.filter((service) => infoOf(service, of)?.state === 'available').length : 0);
	// What was ticked for the apps must not be ticked for the systems.
	function reset() {
		ticked.clear();
		picked.clear();
		forAll = 'service';
	}
	afterNavigate(reset);
	const active = $derived(data.found && data.run?.endedAt === null);
	const isFree = (service: Service) => choices[service.vmid]?.blocked === null && !service.updating;
	const hasUpdate = (service: Service) => infoOf(service)?.state === 'available';
	const choiceOf = (vmid: number): BackupChoice => picked.get(vmid) ?? choices[vmid]?.standard ?? 'snapshot';
	const chosen = $derived(services.filter((service) => ticked.has(service.vmid) && isFree(service)));
	const missingStorage = $derived(chosen.filter(({ vmid }) => choiceOf(vmid) === 'backup' && !choices[vmid]?.storage));
	const waiting = $derived(services.filter(hasUpdate));
	const selectable = $derived(waiting.filter(isFree));
	const allTicked = $derived(selectable.length > 0 && selectable.every((service) => ticked.has(service.vmid)));
	/** Their update command does nothing, so they cannot be chosen. */
	const byHand = $derived(services.filter((service) => byHandOf(infoOf(service))));
	const unclear = $derived(services.filter((service) => ['unknown', 'checking'].includes(infoOf(service)?.state ?? '') && !byHand.includes(service)));
	const current = $derived(services.filter((service) => infoOf(service)?.state === 'current'));

	const byHandWith = (state: ReturnType<typeof byHandOf>) => byHand.filter((service) => byHandOf(infoOf(service)) === state).length;
	const upToDate = $derived(current.length + byHandWith('current'));

	const now = $derived.by(() => {
		if (waiting.length > 0) return { icon: Update, css: 'text-warn', color: 'var(--warn-fill)', title: text.headline[kind] };
		if (byHandWith('available') > 0) return { icon: Update, css: 'text-warn', color: 'var(--warn-fill)', title: text.headline.byHand };
		if (unclear.length > 0 || byHandWith('unknown') > 0) return { icon: Help, css: 'text-soft', color: 'var(--ink-soft)', title: text.headline.none };
		return { icon: Check, css: 'text-good', color: 'var(--good)', title: text.headline.good };
	});
	const tones = $derived<Tone[]>([...waiting.map(() => 'warn' as const), ...Array.from({ length: upToDate }, () => 'good' as const), ...Array.from({ length: services.length - waiting.length - upToDate }, () => 'unknown' as const)]);
	const summary = $derived(
		[
			upToDate > 0 ? text.current(upToDate) : '',
			unclear.length > 0 ? text.unknown(unclear.length) : '',
			byHand.length > byHandWith('current') ? text.byHand(byHand.length - byHandWith('current')) : ''
		].filter(Boolean).join(', ')
	);

	function versionText({ update, os }: Service): string {
		if (kind === 'os') {
			if (os?.state === 'available') return osText(os);
			if (os?.state === 'current') return text.checkedAt(os.name, formatMoment(os.checkedAt));
			return os?.state === 'unknown' ? os.reason : text.searching;
		}
		if (update?.state === 'available') return `${update.installed} → ${update.latest}`;
		if (update?.state === 'current') return text.version(update.installed);
		return update?.state === 'unknown' ? update.reason : text.checkingVersion;
	}
	const cautionOf = ({ update, updating }: Service) => (kind === 'app' && !updating && update && 'caution' in update ? update.caution : undefined);
	function toggle(vmid: number, on: boolean) {
		if (on) ticked.add(vmid);
		else ticked.delete(vmid);
	}
	/** Not every container can have a snapshot. The row says why and suggests a backup. */
	function chooseForAll(choice: ScheduleBackup) {
		forAll = choice;
		picked.clear();
		if (choice === 'service') return;
		for (const { vmid } of services) {
			picked.set(vmid, choice === 'snapshot' && choices[vmid]?.noSnapshot ? 'backup' : choice);
		}
	}
	function choose(vmid: number, choice: BackupChoice) {
		picked.set(vmid, choice);
		forAll = null;
	}
	const submit: FormSubmit = () => {
		sending = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			sending = false;
			if (result.type === 'success') {
				reset();
				window.scrollTo({ top: 0 });
			}
		};
	};
</script>

<svelte:head><title>{text.title} · Undryx Server</title></svelte:head>

<div>
{#if !data.found}
	<ProblemCard problem={data.problem} large />
{:else}
	<div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
		<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>
		<!-- On the Mac it must not push the card down, which starts at the same place on every page. -->
		<nav class="grid w-full grid-cols-2 gap-1 rounded-xl bg-sunken p-1 sm:-my-2 sm:w-72" aria-label={text.kindsLabel}>
			{#each ['app', 'os'] as const as tab (tab)}
				{const number = $derived(count(tab))}
				<a class="grid min-h-10 place-items-center rounded-lg font-medium {kind === tab ? 'bg-card' : 'text-soft'}" href={tab === 'os' ? resolve('/(app)/updates?art=os') : resolve('/(app)/updates')} aria-current={kind === tab ? 'page' : undefined}>
					{text.kinds[tab]}{number > 0 ? ` · ${number}` : ''}
				</a>
			{/each}
		</nav>
	</div>

	{#if data.run}
		<form id="run" class="hidden" method="POST" action="?{kind === 'os' ? 'art=os&' : ''}/{active ? 'cancel' : 'dismiss'}" {@attach fromAction(enhance)}>
			<input type="hidden" name="csrf" value={data.csrf} />
		</form>
	{/if}
	{#if data.run && active}<BulkRunCard run={data.run} form="run" />{/if}

	{#if services.length === 0}
		<p class="mt-5 text-soft">{text.none[kind]}</p>
	{:else if !active}
		<form method="POST" action={kind === 'os' ? '?art=os&/start' : '?/start'} {@attach fromAction(enhance, () => submit)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<input type="hidden" name="kind" value={kind} />
			<section class="card lit mt-5" aria-label={text.status} style:--glow={now.color}>
				<div class="flex flex-wrap items-center gap-x-6 gap-y-4 p-5 sm:p-6">
					<div class="flex min-w-0 flex-1 basis-64 items-center gap-5 sm:gap-6">
						<ServiceRing {tones} label={t().overview.ring.current} count={waiting.length || undefined} />
						<div class="min-w-0">
							<h2 class="flex items-center gap-2 text-xl font-semibold tracking-tight text-balance sm:text-2xl"><now.icon size={24} class="shrink-0 {now.css} max-sm:hidden" aria-hidden="true" />{now.title}</h2>
							<p class="mt-0.5 text-soft">{summary}</p>
						</div>
					</div>
					{#if waiting.length > 0}<button type="button" class="btn max-sm:w-full" disabled={selectable.length === 0 || allTicked} onclick={() => selectable.forEach(({ vmid }) => ticked.add(vmid))}>{text.selectAll}</button>{/if}
				</div>
				{#if waiting.length > 0}<div class="border-t border-line">{@render rows(waiting)}</div>{/if}
			</section>
			{#if kind === 'os' && waiting.length > 0}<p class="mt-2 px-1 text-sm text-soft">{text.restartNote}</p>{/if}

			{#if data.run}<BulkRunCard run={data.run} form="run" />{/if}

			{#if unclear.length > 0}
				<section class="mt-8" aria-labelledby="unclear">
					<h2 id="unclear" class="section-title mb-3">{text.unclearTitle}</h2>
					<div class="card">{@render rows(unclear)}</div>
				</section>
			{/if}
			{#if byHand.length > 0}
				<section class="mt-8" aria-labelledby="by-hand">
					<h2 id="by-hand" class="section-title mb-3">{text.byHandTitle}</h2>
					<ul class="card divide-y divide-line">
						{#each byHand as service (service.vmid)}
							<li class="relative flex items-center gap-3 px-4 py-3 sm:px-5">
								<ServiceMark icon={service.icon} logo={service.logo} size={22} />
								<span class="min-w-0 flex-1">
									<a class="font-medium wrap-anywhere after:absolute after:inset-0" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(service.vmid) })}>{service.title}</a>
									<span class="text-sm text-soft">{service.vmid}</span>
									<span class="block text-sm text-soft wrap-anywhere">{service.updating ? service.stateLabel : versionText(service)}</span>
								</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
			{#if current.length > 0}
				<section class="mt-8" aria-labelledby="current">
					<h2 id="current" class="section-title mb-3">{text.currentTitle[kind]}</h2>
					<ul class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
						{#each current as service (service.vmid)}
							<li class="card relative flex items-center gap-3 px-4 py-3 transition-colors hover:border-soft/50">
								<ServiceMark icon={service.icon} logo={service.logo} size={22} />
								<span class="min-w-0 flex-1">
									<a class="block font-medium wrap-anywhere after:absolute after:inset-0 after:rounded-[1.25rem]" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(service.vmid) })}>{service.title}</a>
									<span class="block text-sm text-soft wrap-anywhere">{service.updating ? service.stateLabel : versionText(service)}</span>
									{#if cautionOf(service)}<Caution text={cautionOf(service)!} />{/if}
								</span>
								<Check size={18} class="shrink-0 text-good" aria-hidden="true" />
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if chosen.length > 0 || (form && 'message' in form)}
				<div class="floating sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mt-6 p-4 sm:p-5 lg:bottom-4">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<p class="font-medium" role="status">{chosen.length === 0 ? text.nothingPicked : planText(chosen.map(({ vmid }) => choiceOf(vmid)), kind)}</p>
						<button class="btn btn-main w-full sm:w-auto" disabled={sending || chosen.length === 0 || missingStorage.length > 0}>
							<Update size={18} aria-hidden="true" />{sending ? text.starting : text.start}
						</button>
					</div>
					{#if missingStorage.length > 0}
						<p class="mt-2 text-sm">{text.noStorageFor(missingStorage.map((s) => s.title).join(', '))}</p>
					{/if}
					{#if form && 'message' in form}<p class="mt-2 text-bad" role="alert">{form.message}</p>{/if}
					<div class="relative mt-1 -mb-2">
						<details class="group">
							<summary class="flex min-h-11 w-fit items-center gap-1 text-sm text-soft">
								{text.options}<ChevronDown size={16} class="transition-transform group-open:rotate-180" aria-hidden="true" />
							</summary>
							<div class="grid gap-3 pb-1">
								<fieldset>
									<legend class="mb-1.5 text-sm text-soft">{text.backupAll}</legend>
									<div class="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 sm:grid-cols-4">
										{#each ['service', 'snapshot', 'backup', 'none'] as const as id (id)}
											<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
												<input class="sr-only" type="radio" name="forAll" value={id} checked={forAll === id} onchange={() => chooseForAll(id)} />{text.backups[id].label}
											</label>
										{/each}
									</div>
								</fieldset>
								<fieldset>
									<legend class="text-sm text-soft">{text.onError.title}</legend>
									<div class="flex flex-wrap gap-x-6">
										<label class="flex min-h-11 items-center gap-2"><input class="check" type="radio" name="onError" value="continue" defaultChecked />{text.onError.continue}</label>
										<label class="flex min-h-11 items-center gap-2"><input class="check" type="radio" name="onError" value="stop" />{text.onError.stop}</label>
									</div>
								</fieldset>
							</div>
						</details>
						{#if chosen.length > 0}
							<!-- Down here, because on a phone the open options cover the top of the page. -->
							<button type="button" class="absolute top-0 right-0 min-h-11 text-sm text-soft hover:text-ink" aria-label={text.clear.long} onclick={() => ticked.clear()}><span class="max-[374px]:hidden">{text.clear.long}</span><span class="min-[375px]:hidden">{text.clear.short}</span></button>
						{/if}
					</div>
				</div>
			{/if}
		</form>
	{/if}

	{#if data.own?.service && data.own.os}<OwnSystem service={data.own.service} os={data.own.os} security={data.own.security} />{/if}
	{#if data.hostUpdates.length > 0}<HostUpdates hosts={data.hostUpdates} />{/if}

	{#if data.excluded.length > 0 && !active}
		<details class="card group mt-8">
			{@render foldTitle(text.excludedTitle[kind], data.excluded.length)}
			<ul class="divide-y divide-line border-t border-line">
				{#each data.excluded as service (service.vmid)}
					<li class="flex items-center gap-3 px-4 py-2.5 sm:px-5">
						<ServiceMark icon={service.icon} logo={service.logo} size={22} />
						<span class="min-w-0 flex-1">
							<a class="font-medium wrap-anywhere" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(service.vmid) })}>{service.title}</a>
							<span class="text-sm text-soft">{service.vmid}</span>
							<span class="block text-sm text-soft">{service.reason}</span>
						</span>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
{/if}
</div>

{#snippet foldTitle(title: string, number: number)}
	<summary class="flex min-h-14 items-center justify-between gap-3 px-4 sm:px-5">
		<span class="font-medium">{title} <span class="font-normal text-soft">({number})</span></span>
		<ChevronDown size={20} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
	</summary>
{/snippet}

{#snippet rows(entries: Service[])}
	<ul class="divide-y divide-line">
		{#each entries as service (service.vmid)}
			{const info = $derived(choices[service.vmid])}
			{const free = $derived(isFree(service))}
			{const on = $derived(free && ticked.has(service.vmid))}
			{const choice = $derived(choiceOf(service.vmid))}
			<li class="px-4 py-2 sm:px-5">
				<div class="flex flex-wrap items-center gap-x-3 sm:flex-nowrap">
					<label class="flex min-h-14 min-w-0 flex-1 basis-60 items-center gap-3 {free ? 'cursor-pointer' : ''}">
						<input class="check" type="checkbox" name="vmid" value={service.vmid} checked={on} disabled={!free} onchange={(event) => toggle(service.vmid, event.currentTarget.checked)} />
						<ServiceMark icon={service.icon} logo={service.logo} size={22} />
						<span class="min-w-0 flex-1">
							<span class="block font-medium wrap-anywhere">{service.title} <span class="text-sm font-normal text-soft">{service.vmid}</span></span>
							<span class="block text-sm text-soft wrap-anywhere">{service.updating ? service.stateLabel : (info?.blocked ?? versionText(service))}</span>
							{#if cautionOf(service)}<Caution text={cautionOf(service)!} />{/if}
							{#if kind === 'os' && service.os?.state === 'available' && service.os.other.length > 0}
								<span class="block text-sm text-soft wrap-anywhere">{text.otherSources(service.os.other.join(', '))}</span>
							{/if}
						</span>
					</label>
					{#if on && info}
						<select class="field mb-2 ml-9 w-auto flex-1 sm:mb-0 sm:ml-0 sm:w-40 sm:flex-none" name="backup-{service.vmid}" aria-label={text.backupOf(service.title)} value={choice} onchange={(event) => choose(service.vmid, event.currentTarget.value as BackupChoice)}>
							{#each backupChoices as id (id)}
								<option value={id} disabled={(id === 'snapshot' && info.noSnapshot !== null) || (id === 'backup' && !info.storage)}>{id === 'none' ? text.backups.none.summary : text.backups[id].label}</option>
							{/each}
						</select>
					{/if}
				</div>
				{#if data.security?.[service.vmid]}
					<SecurityDetails info={data.security[service.vmid]!} title={service.title} />
				{/if}
				{#if on && info && (info.noSnapshot || info.unsavedDisks.length > 0 || choice === 'none')}
					<div class="pb-2 pl-9 text-sm text-soft">
						{#if info.noSnapshot === 'storage'}
							<p>{text.noSnapshotStorage}</p>
						{:else if info.noSnapshot}
							<p class="wrap-anywhere">
								{text.noSnapshot} <span class="font-mono">{info.bindMounts.join(', ')}</span>.
								{choice === 'backup' ? text.folderNotInBackup : ''}
							</p>
						{/if}
						{#if choice === 'backup' && info.unsavedDisks.length > 0}
							<p class="wrap-anywhere">{text.panel.notInBackup} <span class="font-mono">{info.unsavedDisks.join(', ')}</span></p>
						{/if}
						{#if choice === 'none'}<p>{text.backups.none.hint}</p>{/if}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}
