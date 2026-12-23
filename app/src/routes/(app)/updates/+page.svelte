<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import { fromAction } from 'svelte/attachments';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { enhance } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import BulkRunCard from '#lib/components/BulkRunCard.svelte';
	import SecurityDetails from '#lib/components/SecurityDetails.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import ServiceIcon from '#lib/components/ServiceIcon.svelte';
	import { formatMoment, formatShortDate } from '#lib/format.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import type { BackupChoice, ScheduleBackup, Service, UpdateKind } from '#lib/types.ts';
	import { backupText, kindText, osText, planText, scheduleBackupText } from '#lib/updates.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ticked = new SvelteSet<number>();
	/** Only for this run. Services without an entry use their saved default. */
	const picked = new SvelteMap<number, BackupChoice>();
	/** The last choice for all of them. null: they differ. */
	let forAll = $state<ScheduleBackup | null>('service');
	let sending = $state(false);

	const kinds: BackupChoice[] = ['snapshot', 'backup', 'none'];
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
	const unclear = $derived(services.filter((service) => ['unknown', 'checking'].includes(infoOf(service)?.state ?? '')));
	const current = $derived(services.filter((service) => infoOf(service)?.state === 'current'));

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
	function toggleAll() {
		const on = !allTicked;
		for (const { vmid } of selectable) toggle(vmid, on);
	}
	/** A snapshot is impossible with a folder of the host. The row says why and suggests a backup. */
	function chooseForAll(choice: ScheduleBackup) {
		forAll = choice;
		picked.clear();
		if (choice === 'service') return;
		for (const { vmid } of services) {
			picked.set(vmid, choice === 'snapshot' && (choices[vmid]?.bindMounts.length ?? 0) > 0 ? 'backup' : choice);
		}
	}
	function choose(vmid: number, choice: BackupChoice) {
		picked.set(vmid, choice);
		forAll = null;
	}
	/** What is ticked stays ticked. */
	const keepChoice: FormSubmit = () => ({ update }) => update({ reset: false });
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

	{#if services.length === 0}
		<p class="mt-3 text-soft">{kind === 'os' ? 'OS-Updates kann die App nur in Containern mit Debian oder Ubuntu. Hier gibt es keine.' : 'Aktualisieren kann die App nur Container mit dem Tag „community-script“. Hier gibt es keine.'}</p>
	{:else if !active}
		{#if kind === 'os'}
			<form method="POST" action="?art=os&/expert" class="card mt-6" {@attach fromAction(enhance, () => keepChoice)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<label class="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 sm:px-5">
					<span>
						<span class="block font-medium">Profi-Ansicht</span>
						<span class="block text-sm text-soft">Zeigt, welche Sicherheitslücken die Updates schließen. Dafür gehen Paketnamen und Versionen an OSV.dev.</span>
					</span>
					<input class="size-6 shrink-0 accent-accent" type="checkbox" name="expert" checked={data.security !== null} onchange={(event) => event.currentTarget.form?.requestSubmit()} />
				</label>
			</form>
		{/if}
		<form method="POST" action={kind === 'os' ? '?art=os&/start' : '?/start'} class="mt-6" {@attach fromAction(enhance, () => submit)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<input type="hidden" name="kind" value={kind} />
			{#if waiting.length > 0}
				<div class="mb-2 flex min-h-11 items-center justify-between gap-3">
					<h2 class="section-title">{kind === 'os' ? 'OS-Updates da' : 'Update da'}</h2>
					<button type="button" class="btn bg-transparent px-3" disabled={selectable.length === 0} onclick={toggleAll}>{allTicked ? 'Auswahl aufheben' : 'Alle auswählen'}</button>
				</div>
				{@render list(waiting)}
			{:else}
				<div class="card flex items-start gap-3 p-5 sm:p-6">
					<Check size={22} class="mt-0.5 shrink-0 {unclear.length > 0 ? 'text-soft' : 'text-good'}" aria-hidden="true" />
					<div>
						<h2 class="font-semibold">{unclear.length > 0 ? 'Keine Updates gefunden' : 'Alles aktuell'}</h2>
						{#if unclear.length > 0}<p class="text-soft">Bei {unclear.length === 1 ? 'einem Container' : `${unclear.length} Containern`} ist unbekannt, ob es ein Update gibt.</p>{/if}
					</div>
				</div>
			{/if}
			{#if kind === 'os'}<p class="mt-2 px-1 text-sm text-soft">Nach dem Update startet ein Container neu, wenn seine Programme sonst alte Pakete weiter nutzen würden.</p>{/if}

			<div class="mt-6 grid gap-3">
				{#if unclear.length > 0}{@render fold('Unbekannt, ob es ein Update gibt', unclear)}{/if}
				{#if current.length > 0}{@render fold(kind === 'os' ? 'OS ist aktuell' : 'Aktuell', current)}{/if}
			</div>

			{#if chosen.length > 0 || (form && 'message' in form)}
				<div class="floating sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mt-6 p-4 sm:p-5 lg:bottom-4">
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
					<details class="group mt-1 -mb-2">
						<summary class="flex min-h-11 w-fit list-none items-center gap-1 text-sm text-soft [&::-webkit-details-marker]:hidden">
							Optionen für diesen Lauf<ChevronDown size={16} class="transition-transform group-open:rotate-180" aria-hidden="true" />
						</summary>
						<div class="grid gap-3 pb-1">
							<fieldset>
								<legend class="mb-1.5 text-sm text-soft">Alle vorher sichern</legend>
								<div class="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 sm:grid-cols-4">
									{#each ['service', 'snapshot', 'backup', 'none'] as const as id (id)}
										<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
											<input class="sr-only" type="radio" name="forAll" value={id} checked={forAll === id} onchange={() => chooseForAll(id)} />{scheduleBackupText[id].label}
										</label>
									{/each}
								</div>
							</fieldset>
							<fieldset>
								<legend class="text-sm text-soft">Übrige Container nach einem Fehler</legend>
								<div class="flex flex-wrap gap-x-6">
									<label class="flex min-h-11 items-center gap-2"><input class="size-5 accent-accent" type="radio" name="onError" value="continue" defaultChecked />Weitermachen</label>
									<label class="flex min-h-11 items-center gap-2"><input class="size-5 accent-accent" type="radio" name="onError" value="stop" />Anhalten</label>
								</div>
							</fieldset>
						</div>
					</details>
				</div>
			{/if}
		</form>
	{/if}

	{#if data.excluded.length > 0 && !active}
		<details class="card group mt-3">
			{@render foldTitle(kind === 'os' ? 'Hier gehen keine OS-Updates' : 'Hier geht der Update-Befehl nicht', data.excluded.length)}
			<ul class="divide-y divide-line border-t border-line">
				{#each data.excluded as service (service.vmid)}
					<li class="flex items-center gap-3 px-4 py-2.5 sm:px-5">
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

	<section class="mt-3" aria-label="Snapshots von Updates">
		<details class="card group" open={data.snapshots.some((snapshot) => snapshot.problem)}>
			{@render foldTitle('Snapshots von Updates', data.snapshots.length)}
			<ul class="divide-y divide-line border-t border-line">
				{#each data.snapshots as snapshot (`${snapshot.vmid}-${snapshot.name}-${snapshot.deleteAt}`)}
					<li class="px-4 py-3 sm:px-5">
						<div class="flex flex-wrap items-baseline justify-between gap-x-3">
							<p class="font-medium wrap-anywhere">{snapshot.title}</p>
							<p class="text-sm text-soft">Wird ab {formatShortDate(snapshot.deleteAt)} gelöscht</p>
						</div>
						<p class="font-mono text-sm text-soft wrap-anywhere">{snapshot.name}</p>
						{#if snapshot.problem}<p class="mt-0.5 text-sm">{snapshot.problem.title}. {snapshot.problem.hint}</p>{/if}
					</li>
				{/each}
				<li class="px-4 py-3 text-sm text-soft sm:px-5">
					Die App behält höchstens einen pro Container und löscht ihn nach {data.snapshotDays === 1 ? 'einem Tag' : `${data.snapshotDays} Tagen`}. Deine eigenen Snapshots fasst sie nie an.
					<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen')}>Ändern</a>
				</li>
			</ul>
		</details>
	</section>
{/if}
</div>

{#snippet foldTitle(title: string, number: number)}
	<summary class="flex min-h-14 list-none items-center justify-between gap-3 px-4 sm:px-5 [&::-webkit-details-marker]:hidden">
		<span class="font-medium">{title} <span class="font-normal text-soft">({number})</span></span>
		<ChevronDown size={20} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
	</summary>
{/snippet}

{#snippet fold(title: string, entries: Service[])}
	<details class="card group">
		{@render foldTitle(title, entries.length)}
		<div class="border-t border-line">{@render rows(entries)}</div>
	</details>
{/snippet}

{#snippet list(entries: Service[])}
	<div class="card">{@render rows(entries)}</div>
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
						<select class="field mb-2 ml-9 w-auto flex-1 sm:mb-0 sm:ml-0 sm:w-40 sm:flex-none" name="backup-{service.vmid}" aria-label="{service.title} vorher sichern" value={choice} onchange={(event) => choose(service.vmid, event.currentTarget.value as BackupChoice)}>
							{#each kinds as id (id)}
								<option value={id} disabled={(id === 'snapshot' && info.bindMounts.length > 0) || (id === 'backup' && !info.storage)}>{id === 'none' ? 'Ohne Sicherung' : backupText[id].label}</option>
							{/each}
						</select>
					{/if}
				</div>
				{#if data.security?.[service.vmid]}
					<SecurityDetails info={data.security[service.vmid]!} title={service.title} />
				{/if}
				{#if on && info && (info.bindMounts.length > 0 || choice === 'none')}
					<div class="pb-2 pl-9 text-sm text-soft">
						{#if info.bindMounts.length > 0}
							<p class="wrap-anywhere">
								Kein Snapshot möglich, der Container nutzt einen Ordner vom Host: <span class="font-mono">{info.bindMounts.join(', ')}</span>.
								{choice === 'backup' ? 'Der Ordner ist nicht im Backup.' : ''}
							</p>
						{/if}
						{#if choice === 'none'}<p>{backupText.none.hint}</p>{/if}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}
