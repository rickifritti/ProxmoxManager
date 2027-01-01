<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import Caution from './Caution.svelte';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import type { FormSubmit } from '#lib/forms.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { Schedule, Service } from '#lib/types.ts';
	import { byHandOf } from '#lib/updates.ts';

	let {
		schedule = null,
		services,
		withoutCheck,
		csrf,
		onsaved
	}: { schedule?: Schedule | null; services: Service[]; withoutCheck: number[]; csrf: string; onsaved: () => void } = $props();

	const text = t().schedules.form;
	const updates = t().updates;
	const start = untrack(() => schedule);
	const uid = $props.id();
	let kind = $state(start?.kind ?? 'app');
	const possible = $derived(services.filter((service) => (kind === 'os' ? service.os : service.update)));
	let repeat = $state(start?.repeat ?? 'weekly');
	let backup = $state(start?.backup ?? 'service');
	let autoRollback = $state(start?.autoRollback ?? false);
	/** Why there is no automatic way back. null if there is. */
	const noUndo = $derived(
		kind === 'os' ? text.noUndo.os
		: backup === 'snapshot' || backup === 'service' ? null
		: text.noUndo[backup]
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
			else if (result.type === 'failure') message = String(result.data?.message ?? text.notSaved);
		};
	};
	const repeats = ['daily', 'weekly', 'monthly'] as const;
</script>

<form method="POST" action="?/save" class="grid gap-5" {@attach fromAction(enhance, () => submit)}>
	<input type="hidden" name="csrf" value={csrf} />
	<input type="hidden" name="id" value={start?.id ?? ''} />
	<input type="hidden" name="zone" value={zone} />
	<fieldset>
		<legend class="mb-2 text-soft">{text.what}</legend>
		<div class="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1">
			{#each ['app', 'os'] as const as id (id)}
				<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
					<input class="sr-only" type="radio" name="kind" value={id} bind:group={kind} />{updates.kinds[id]}
				</label>
			{/each}
		</div>
	</fieldset>
	<fieldset>
		<legend class="mb-2 text-soft">{text.howOften}</legend>
		<div class="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1">
			{#each repeats as id (id)}
				<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
					<input class="sr-only" type="radio" name="repeat" value={id} bind:group={repeat} />{text.repeats[id]}
				</label>
			{/each}
		</div>
	</fieldset>
	<div class="grid grid-cols-2 gap-3">
		{#if repeat === 'weekly'}
			<label class="grid gap-1.5"><span class="text-soft">{text.weekday}</span>
				<select class="field" name="weekday" value={String(start?.weekday ?? 7)}>
					{#each t().schedules.weekdays as name, i (name)}<option value={String(i + 1)}>{name}</option>{/each}
				</select>
			</label>
		{:else if repeat === 'monthly'}
			<label class="grid gap-1.5"><span class="text-soft">{text.monthday}</span>
				<select class="field" name="monthday" value={String(start?.monthday ?? 1)}>
					{#each { length: 28 }, i (i)}<option value={String(i + 1)}>{t().schedules.dayOfMonth(i + 1)}</option>{/each}
				</select>
			</label>
		{/if}
		<label class="grid gap-1.5"><span class="text-soft">{text.time}</span>
			<input class="field" type="time" name="time" required defaultValue={start?.time ?? '04:00'} />
		</label>
	</div>
	<fieldset>
		<legend class="text-soft">{text.which}</legend>
		<label class="flex min-h-11 items-center gap-2"><input class="check" type="radio" name="scope" value="all" bind:group={scope} />{text.all[kind]}</label>
		<label class="flex min-h-11 items-center gap-2"><input class="check" type="radio" name="scope" value="some" bind:group={scope} />{text.some}</label>
		{#if scope === 'some'}
			<ul class="mt-1 divide-y divide-line rounded-xl border border-line">
				{#each possible as service (service.vmid)}
					{const info = $derived(kind === 'os' ? service.os : service.update)}
					<li>
						<label class="flex min-h-12 items-center gap-3 px-3 py-1.5">
							<input class="check" type="checkbox" name="vmid" value={service.vmid} defaultChecked={start?.vmids?.includes(service.vmid) ?? false} />
							<span class="min-w-0">
								<span class="block wrap-anywhere">{service.title} <span class="text-sm text-soft">{service.vmid}</span></span>
								{#if info?.state === 'unknown'}<span class="block text-sm text-soft">{byHandOf(info) ? info.reason : text.leftOut}</span>{/if}
								{#if info && 'caution' in info && info.caution}<Caution text={info.caution} />{/if}
							</span>
						</label>
					</li>
				{/each}
			</ul>
		{/if}
	</fieldset>
	<fieldset aria-describedby="{uid}-backup">
		<legend class="mb-2 text-soft">{updates.panel.backupFirst}</legend>
		<div class="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 sm:grid-cols-4">
			{#each ['service', 'snapshot', 'backup', 'none'] as const as id (id)}
				<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
					<input class="sr-only" type="radio" name="backup" value={id} bind:group={backup} />{updates.backups[id].label}
				</label>
			{/each}
		</div>
		<p id="{uid}-backup" class="mt-2 text-sm text-soft">{backup === 'snapshot' ? text.snapshotHint : updates.backups[backup].hint}</p>
	</fieldset>
	<div>
		<label class="flex min-h-11 items-center justify-between gap-4 {noUndo ? 'text-soft' : ''}">
			<span class="font-medium">{text.undo}</span>
			<input class="switch" type="checkbox" name="autoRollback" checked={autoRollback && !noUndo} disabled={noUndo !== null} onchange={(event) => (autoRollback = event.currentTarget.checked)} aria-describedby="{uid}-undo" />
		</label>
		<div id="{uid}-undo" class="mt-1 grid gap-1 text-sm text-soft">
			<p>{noUndo ?? text.undoHint}</p>
			{#if !noUndo && backup === 'service'}<p>{text.undoOnlySnapshots}</p>{/if}
			{#if autoRollback && !noUndo && unchecked.length > 0}
				<p class="wrap-anywhere">{text.undoWithout(unchecked.map((service) => service.title).join(', '))}</p>
			{/if}
		</div>
	</div>
	<fieldset>
		<legend class="text-soft">{updates.onError.title}</legend>
		<div class="flex flex-wrap gap-x-6">
			<label class="flex min-h-11 items-center gap-2"><input class="check" type="radio" name="onError" value="continue" defaultChecked={start?.onError !== 'stop'} />{updates.onError.continue}</label>
			<label class="flex min-h-11 items-center gap-2"><input class="check" type="radio" name="onError" value="stop" defaultChecked={start?.onError === 'stop'} />{updates.onError.stop}</label>
		</div>
	</fieldset>
	<div class="flex flex-wrap items-center gap-3">
		<button class="btn btn-main" aria-describedby="{uid}-message">{text.save}</button>
		<p id="{uid}-message" class="text-bad" role="status">{message}</p>
	</div>
</form>
