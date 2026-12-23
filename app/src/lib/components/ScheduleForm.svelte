<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import type { FormSubmit } from '#lib/forms.ts';
	import { weekdays } from '#lib/schedules.ts';
	import { kindText, scheduleBackupText } from '#lib/updates.ts';
	import type { Schedule, Service } from '#lib/types.ts';

	let {
		schedule = null,
		services,
		withoutCheck,
		csrf,
		onsaved
	}: { schedule?: Schedule | null; services: Service[]; withoutCheck: number[]; csrf: string; onsaved: () => void } = $props();

	const start = untrack(() => schedule);
	const uid = $props.id();
	let kind = $state(start?.kind ?? 'app');
	const possible = $derived(services.filter((service) => (kind === 'os' ? service.os : service.update)));
	let repeat = $state(start?.repeat ?? 'weekly');
	let backup = $state(start?.backup ?? 'service');
	let autoRollback = $state(start?.autoRollback ?? false);
	/** Why there is no automatic way back. null if there is. */
	const noUndo = $derived(
		kind === 'os' ? 'Geht bisher nur bei Apps.'
		: backup === 'snapshot' || backup === 'service' ? null
		: backup === 'backup' ? 'Geht nur mit „Snapshot“. Ein Backup stellst du in Proxmox selbst wieder her.'
		: 'Geht nur mit einem Snapshot.'
	);
	const unchecked = $derived(possible.filter((service) => withoutCheck.includes(service.vmid)));
	let scope = $state(start?.vmids ? 'some' : 'all');
	/** The clock of the person who fills this in, not that of the container */
	let zone = $state('');
	let message = $state('');
	onMount(() => (zone = Intl.DateTimeFormat().resolvedOptions().timeZone));

	const submit: FormSubmit = () => {
		message = '';
		return async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') onsaved();
			else if (result.type === 'failure') message = String(result.data?.message ?? 'Nicht gespeichert.');
		};
	};
	const repeats = [
		{ id: 'daily', label: 'Täglich' },
		{ id: 'weekly', label: 'Wöchentlich' },
		{ id: 'monthly', label: 'Monatlich' }
	];
</script>

<form method="POST" action="?/save" class="grid gap-5" {@attach fromAction(enhance, () => submit)}>
	<input type="hidden" name="csrf" value={csrf} />
	<input type="hidden" name="id" value={start?.id ?? ''} />
	<input type="hidden" name="zone" value={zone} />
	<fieldset>
		<legend class="mb-2 text-soft">Was aktualisieren</legend>
		<div class="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1">
			{#each ['app', 'os'] as const as id (id)}
				<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
					<input class="sr-only" type="radio" name="kind" value={id} bind:group={kind} />{kindText[id]}
				</label>
			{/each}
		</div>
	</fieldset>
	<fieldset>
		<legend class="mb-2 text-soft">Wie oft</legend>
		<div class="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1">
			{#each repeats as { id, label } (id)}
				<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
					<input class="sr-only" type="radio" name="repeat" value={id} bind:group={repeat} />{label}
				</label>
			{/each}
		</div>
	</fieldset>
	<div class="grid grid-cols-2 gap-3">
		{#if repeat === 'weekly'}
			<label class="grid gap-1.5"><span class="text-soft">Wochentag</span>
				<select class="field" name="weekday" value={String(start?.weekday ?? 7)}>
					{#each weekdays as name, i (name)}<option value={String(i + 1)}>{name}</option>{/each}
				</select>
			</label>
		{:else if repeat === 'monthly'}
			<label class="grid gap-1.5"><span class="text-soft">Tag im Monat</span>
				<select class="field" name="monthday" value={String(start?.monthday ?? 1)}>
					{#each { length: 28 }, i (i)}<option value={String(i + 1)}>{i + 1}.</option>{/each}
				</select>
			</label>
		{/if}
		<label class="grid gap-1.5"><span class="text-soft">Uhrzeit</span>
			<input class="field" type="time" name="time" required defaultValue={start?.time ?? '04:00'} />
		</label>
	</div>
	<fieldset>
		<legend class="text-soft">Welche Container</legend>
		<label class="flex min-h-11 items-center gap-2"><input class="size-5 accent-accent" type="radio" name="scope" value="all" bind:group={scope} />{kind === 'os' ? 'Alle mit OS-Updates' : 'Alle mit Updates'}, auch künftige Container</label>
		<label class="flex min-h-11 items-center gap-2"><input class="size-5 accent-accent" type="radio" name="scope" value="some" bind:group={scope} />Nur bestimmte Container</label>
		{#if scope === 'some'}
			<ul class="mt-1 divide-y divide-line rounded-xl border border-line">
				{#each possible as service (service.vmid)}
					<li>
						<label class="flex min-h-12 items-center gap-3 px-3 py-1.5">
							<input class="size-5 shrink-0 accent-accent" type="checkbox" name="vmid" value={service.vmid} defaultChecked={start?.vmids?.includes(service.vmid) ?? false} />
							<span class="min-w-0">
								<span class="block wrap-anywhere">{service.title} <span class="text-sm text-soft">{service.vmid}</span></span>
								{#if (kind === 'os' ? service.os : service.update)?.state === 'unknown'}<span class="block text-sm text-soft">Wird ausgelassen, solange unbekannt ist, ob es Updates gibt</span>{/if}
							</span>
						</label>
					</li>
				{/each}
			</ul>
		{/if}
	</fieldset>
	<fieldset aria-describedby="{uid}-backup">
		<legend class="mb-2 text-soft">Vorher sichern</legend>
		<div class="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 sm:grid-cols-4">
			{#each ['service', 'snapshot', 'backup', 'none'] as const as id (id)}
				<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
					<input class="sr-only" type="radio" name="backup" value={id} bind:group={backup} />{scheduleBackupText[id].label}
				</label>
			{/each}
		</div>
		<p id="{uid}-backup" class="mt-2 text-sm text-soft">{scheduleBackupText[backup].hint}</p>
	</fieldset>
	<div>
		<label class="flex min-h-11 items-center gap-3 {noUndo ? 'text-soft' : ''}">
			<input class="size-6 shrink-0 accent-accent" type="checkbox" name="autoRollback" checked={autoRollback && !noUndo} disabled={noUndo !== null} onchange={(event) => (autoRollback = event.currentTarget.checked)} aria-describedby="{uid}-undo" />
			<span class="font-medium">Bei Fehler automatisch zurückrollen</span>
		</label>
		<div id="{uid}-undo" class="mt-1 grid gap-1 text-sm text-soft">
			<p>{noUndo ?? 'Antwortet der Dienst nach dem Update nicht mehr, holt die App den Snapshot zurück. Was seit dem Snapshot dazukam, geht dabei verloren.'}</p>
			{#if !noUndo && backup === 'service'}<p>Das gilt für jeden Container, der einen Snapshot bekommt. Container mit „Backup“ oder „Nichts“ rollt die App nicht zurück.</p>{/if}
			{#if autoRollback && !noUndo && unchecked.length > 0}
				<p class="wrap-anywhere">Geht nicht bei: {unchecked.map((service) => service.title).join(', ')}. Dort fehlt die Adresse für den Funktionscheck. Du trägst sie beim Dienst ein.</p>
			{/if}
		</div>
	</div>
	<fieldset>
		<legend class="text-soft">Übrige Container nach einem Fehler</legend>
		<div class="flex flex-wrap gap-x-6">
			<label class="flex min-h-11 items-center gap-2"><input class="size-5 accent-accent" type="radio" name="onError" value="continue" defaultChecked={start?.onError !== 'stop'} />Weitermachen</label>
			<label class="flex min-h-11 items-center gap-2"><input class="size-5 accent-accent" type="radio" name="onError" value="stop" defaultChecked={start?.onError === 'stop'} />Anhalten</label>
		</div>
	</fieldset>
	<div class="flex flex-wrap items-center gap-3">
		<button class="btn btn-main" aria-describedby="{uid}-message">Speichern</button>
		<p id="{uid}-message" class="text-bad" role="status">{message}</p>
	</div>
</form>
