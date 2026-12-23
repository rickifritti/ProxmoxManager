<script lang="ts">
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import { fromAction } from 'svelte/attachments';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { enhance } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import BulkRunCard from '#lib/components/BulkRunCard.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceIcon from '#lib/components/ServiceIcon.svelte';
	import { formatMoment, formatShortDate } from '#lib/format.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import type { BackupChoice, Service, UpdateKind } from '#lib/types.ts';
	import { formatRun } from '#lib/schedules.ts';
	import { backupText, kindText, osText, planText } from '#lib/updates.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ticked = new SvelteSet<number>();
	/** Only for this run. Services without an entry use their saved default. */
	const picked = new SvelteMap<number, BackupChoice>();
	let sending = $state(false);

	const kinds: BackupChoice[] = ['snapshot', 'backup', 'none'];
	const choices = $derived(data.found ? data.choices : {});
	const kind = $derived<UpdateKind>(data.found ? data.kind : 'app');
	const infoOf = (service: Service, of: UpdateKind = kind) => (of === 'os' ? service.os : service.update);
	const services = $derived(data.found ? data.services.filter((service) => infoOf(service)) : []);
	const count = (of: UpdateKind) => (data.found ? data.services.filter((service) => infoOf(service, of)?.state === 'available').length : 0);
	// What was ticked for the apps must not be ticked for the systems.
	afterNavigate(() => {
		ticked.clear();
		picked.clear();
	});
	const active = $derived(data.found && data.run?.endedAt === null);
	const isFree = (service: Service) => choices[service.vmid]?.blocked === null && !service.updating;
	const hasUpdate = (service: Service) => infoOf(service)?.state === 'available';
	const choiceOf = (vmid: number): BackupChoice => picked.get(vmid) ?? choices[vmid]?.standard ?? 'snapshot';
	const chosen = $derived(services.filter((service) => ticked.has(service.vmid) && isFree(service)));
	const missingStorage = $derived(chosen.filter(({ vmid }) => choiceOf(vmid) === 'backup' && !choices[vmid]?.storage));
	const nextSchedule = $derived(data.found ? data.schedules.find((schedule) => schedule.nextAt !== null) : undefined);
	const available = $derived(services.filter(hasUpdate).length);
	const groups = $derived(
		[
			{ title: kind === 'os' ? 'OS-Updates da' : 'Update da', list: services.filter(hasUpdate) },
			{ title: 'Unbekannt, ob es ein Update gibt', list: services.filter((s) => infoOf(s)?.state === 'unknown' || infoOf(s)?.state === 'checking') },
			{ title: kind === 'os' ? 'OS ist aktuell' : 'Aktuell', list: services.filter((s) => infoOf(s)?.state === 'current') }
		].filter((group) => group.list.length > 0)
	);

	function versionText({ update, os }: Service): string {
		if (kind === 'os') {
			if (os?.state === 'available') return osText(os);
			if (os?.state === 'current') return `${os.name} · geprüft ${formatMoment(os.checkedAt)}`;
			return os?.state === 'unknown' ? os.reason : 'Es wird nach Paketen gesucht …';
		}
		if (update?.state === 'available') return `${update.installed} → ${update.latest}`;
		if (update?.state === 'current') return `Version ${update.installed}`;
		return update?.state === 'unknown' ? update.reason : 'Die Version wird geprüft …';
	}
	function toggle(vmid: number, on: boolean) {
		if (on) ticked.add(vmid);
		else ticked.delete(vmid);
	}
	function tickAll() {
		ticked.clear();
		for (const service of services) if (hasUpdate(service) && isFree(service)) ticked.add(service.vmid);
	}
	/** A snapshot is impossible with a folder of the host. The row says why and suggests a backup. */
	function chooseForAll(kind: BackupChoice | null) {
		picked.clear();
		if (!kind) return;
		for (const { vmid } of services) {
			picked.set(vmid, kind === 'snapshot' && (choices[vmid]?.bindMounts.length ?? 0) > 0 ? 'backup' : kind);
		}
	}
	const submit: FormSubmit = () => {
		sending = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			sending = false;
			if (result.type === 'success') {
				ticked.clear();
				picked.clear();
				window.scrollTo({ top: 0 });
			}
		};
	};
</script>

<svelte:head><title>Updates · ProxmoxManager</title></svelte:head>

<div class="mx-auto max-w-3xl">
{#if !data.found}
	<ProblemCard problem={data.problem} large />
{:else}
	<h1 class="text-3xl font-semibold tracking-tight">Updates</h1>
	<nav class="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 sm:max-w-sm" aria-label="Art der Updates">
		{#each ['app', 'os'] as const as tab (tab)}
			{const number = $derived(count(tab))}
			<a class="grid min-h-11 place-items-center rounded-lg font-medium {kind === tab ? 'bg-card' : 'text-soft'}" href={tab === 'os' ? resolve('/(app)/updates?art=os') : resolve('/(app)/updates')} aria-current={kind === tab ? 'page' : undefined}>
				{kindText[tab]}{number > 0 ? ` · ${number}` : ''}
			</a>
		{/each}
	</nav>

	{#if data.run}<BulkRunCard run={data.run} csrf={data.csrf} />{/if}

	{#if services.length > 0}
		<a class="card mt-6 flex min-h-16 items-center gap-3 px-5 py-3 hover:bg-sunken/50 sm:px-6" href={resolve('/(app)/updates/zeitplaene')}>
			<CalendarClock size={22} class="shrink-0 text-soft" aria-hidden="true" />
			<span class="min-w-0 flex-1">
				<span class="block font-medium">Zeitpläne</span>
				<span class="block text-sm text-soft">
					{#if nextSchedule}{nextSchedule.waiting ? 'Wartet noch' : `Nächster Lauf: ${formatRun(nextSchedule.nextAt!, nextSchedule.zone)} · ${kindText[nextSchedule.kind]}`}{:else if data.schedules.length > 0}Alle pausiert{:else}Updates nachts von selbst laufen lassen{/if}
				</span>
			</span>
			<ChevronRight size={18} class="shrink-0 text-soft" aria-hidden="true" />
		</a>
	{/if}

	{#if services.length === 0}
		<p class="mt-3 text-soft">{kind === 'os' ? 'OS-Updates kann die App nur in Containern mit Debian oder Ubuntu. Hier gibt es keine.' : 'Aktualisieren kann die App nur Container mit dem Tag „community-script“. Hier gibt es keine.'}</p>
	{:else if !active}
		<form method="POST" action="?/start" class="mt-6" {@attach fromAction(enhance, () => submit)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<input type="hidden" name="kind" value={kind} />
			<div class="card grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
				<div role="group" aria-labelledby="which">
					<p id="which" class="mb-2 text-soft">Auswahl</p>
					<div class="flex flex-wrap gap-2">
						<button type="button" class="btn" disabled={available === 0} onclick={tickAll}>Alle mit Updates</button>
						<button type="button" class="btn bg-transparent text-soft" disabled={ticked.size === 0} onclick={() => ticked.clear()}>Keine</button>
					</div>
				</div>
				<div role="group" aria-labelledby="how">
					<p id="how" class="mb-2 text-soft">Vorher sichern</p>
					<div class="flex flex-wrap gap-2">
						<button type="button" class="btn" onclick={() => chooseForAll('snapshot')}>Alle mit Snapshot</button>
						<button type="button" class="btn" onclick={() => chooseForAll('none')}>Alle ohne</button>
						<button type="button" class="btn" onclick={() => chooseForAll(null)}>Meine Standards</button>
					</div>
				</div>
				<fieldset class="sm:col-span-2">
					<legend class="text-soft">Bei einem Fehler</legend>
					<div class="flex flex-wrap gap-x-6">
						<label class="flex min-h-11 items-center gap-2"><input class="size-5 accent-accent" type="radio" name="onError" value="continue" defaultChecked />Weitermachen</label>
						<label class="flex min-h-11 items-center gap-2"><input class="size-5 accent-accent" type="radio" name="onError" value="stop" />Anhalten</label>
					</div>
				</fieldset>
				<p class="text-sm text-soft sm:col-span-2">Gilt nur für diesen Lauf. Den Standard änderst du auf der Seite des Dienstes.</p>
				{#if kind === 'os'}<p class="text-sm text-soft sm:col-span-2">Nach dem Update startet ein Container neu, wenn seine Programme sonst alte Pakete weiter nutzen würden.</p>{/if}
			</div>

			{#each groups as group (group.title)}
				<h2 class="section-title mt-8 mb-3">{group.title}</h2>
				<ul class="card divide-y divide-line">
					{#each group.list as service (service.vmid)}
						{const info = $derived(choices[service.vmid])}
						{const free = $derived(isFree(service))}
						{const on = $derived(free && ticked.has(service.vmid))}
						<li class="px-4 py-2 sm:px-5">
							<label class="flex min-h-14 items-center gap-3 {free ? 'cursor-pointer' : ''}">
								<input class="size-6 shrink-0 accent-accent" type="checkbox" name="vmid" value={service.vmid} checked={on} disabled={!free} onchange={(event) => toggle(service.vmid, event.currentTarget.checked)} />
								<span class="text-soft"><ServiceIcon name={service.icon} size={22} /></span>
								<span class="min-w-0 flex-1">
									<span class="block font-medium wrap-anywhere">{service.title} <span class="text-sm font-normal text-soft">{service.vmid}</span></span>
									<span class="block text-sm text-soft wrap-anywhere">{service.updating ? service.stateLabel : (info?.blocked ?? versionText(service))}</span>
									{#if kind === 'os' && service.os?.state === 'available' && service.os.other.length > 0}
										<span class="block text-sm text-soft wrap-anywhere">Dabei sind auch Pakete aus anderen Quellen: {service.os.other.join(', ')}</span>
									{/if}
								</span>
							</label>
							{#if on && info}
								{const choice = $derived(choiceOf(service.vmid))}
								<fieldset class="pb-3 sm:pl-9">
									<legend class="sr-only">{service.title} vorher sichern</legend>
									<div class="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1 sm:max-w-sm">
										{#each kinds as kind (kind)}
											<label class="grid min-h-11 place-items-center rounded-lg text-[0.9375rem] font-medium has-checked:bg-card has-disabled:text-soft has-disabled:line-through has-focus-visible:outline-2">
												<input class="sr-only" type="radio" name="backup-{service.vmid}" value={kind} checked={choice === kind} disabled={(kind === 'snapshot' && info.bindMounts.length > 0) || (kind === 'backup' && !info.storage)} onchange={() => picked.set(service.vmid, kind)} />
												{backupText[kind].label}
											</label>
										{/each}
									</div>
									{#if info.bindMounts.length > 0}
										<p class="mt-2 text-sm text-soft wrap-anywhere">
											Ein Snapshot geht hier nicht, weil der Container einen Ordner vom Host nutzt: <span class="font-mono">{info.bindMounts.join(', ')}</span>.
											{choice === 'backup' ? 'Der Ordner ist nicht im Backup.' : ''}
										</p>
									{/if}
									{#if choice === 'backup' && info.storage}<p class="mt-2 text-sm text-soft">Das Backup landet auf {info.storage}.</p>{/if}
									{#if choice === 'none'}<p class="mt-2 text-sm">{backupText.none.hint}</p>{/if}
								</fieldset>
							{/if}
						</li>
					{/each}
				</ul>
			{/each}

			<div class="floating sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mt-8 p-4 sm:p-5 md:bottom-4">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<p class="font-medium" role="status">{chosen.length === 0 ? 'Noch nichts gewählt' : planText(chosen.map(({ vmid }) => choiceOf(vmid)), kind)}</p>
					<button class="btn btn-main w-full sm:w-auto" disabled={sending || chosen.length === 0 || missingStorage.length > 0}>
						<Update size={18} aria-hidden="true" />{sending ? 'Startet …' : 'Jetzt aktualisieren'}
					</button>
				</div>
				{#if missingStorage.length > 0}
					<p class="mt-2 text-sm">„Backup“ geht hier nicht, weil es in Proxmox keinen Speicher dafür gibt: {missingStorage.map((s) => s.title).join(', ')}</p>
				{/if}
				{#if form && 'message' in form}<p class="mt-2 text-bad" role="alert">{form.message}</p>{/if}
			</div>
		</form>
	{/if}

	{#if data.excluded.length > 0}
		<details class="card mt-8 p-5 sm:p-6">
			<summary class="section-title">{kind === 'os' ? 'Hier gehen keine OS-Updates' : 'Hier geht der Update-Befehl nicht'} ({data.excluded.length})</summary>
			<ul class="mt-3 divide-y divide-line">
				{#each data.excluded as service (service.vmid)}
					<li class="flex items-center gap-3 py-2.5">
						<span class="text-soft"><ServiceIcon name={service.icon} size={22} /></span>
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

	<section class="card mt-8 p-5 sm:p-6" aria-labelledby="tidy">
		<h2 id="tidy" class="section-title">Snapshots von Updates</h2>
		<p class="mt-1 text-soft">
			Die App behält höchstens einen pro Container und löscht ihn nach {data.snapshotDays === 1 ? 'einem Tag' : `${data.snapshotDays} Tagen`}. Deine eigenen Snapshots fasst sie nie an.
			<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen')}>Ändern</a>
		</p>
		<ul class="mt-3 divide-y divide-line">
			{#each data.snapshots as snapshot (`${snapshot.vmid}-${snapshot.name}-${snapshot.deleteAt}`)}
				<li class="py-2.5">
					<p class="font-medium wrap-anywhere">{snapshot.title}</p>
					<p class="text-sm text-soft wrap-anywhere"><span class="font-mono">{snapshot.name}</span> · wird ab {formatShortDate(snapshot.deleteAt)} gelöscht</p>
					{#if snapshot.problem}<p class="mt-0.5 text-sm">{snapshot.problem.title}. {snapshot.problem.hint}</p>{/if}
				</li>
			{:else}
				<li class="py-1 text-soft">Zurzeit keine</li>
			{/each}
		</ul>
	</section>
{/if}
</div>
