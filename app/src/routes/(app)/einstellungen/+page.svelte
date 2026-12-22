<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { keepValues } from '#lib/forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const themes = [
		{ id: 'auto', label: 'Automatisch' },
		{ id: 'light', label: 'Hell' },
		{ id: 'dark', label: 'Dunkel' }
	];

	/** Display preferences only. They belong to this device, not to the account. */
	function remember(name: string, value: string) {
		document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=strict`;
	}
	function setTheme(theme: string) {
		remember('theme', theme);
		document.documentElement.dataset.theme = theme;
	}
	async function setTech(on: boolean) {
		remember('tech', on ? '1' : '0');
		await refreshAll();
	}
</script>

<svelte:head><title>Einstellungen · Heimnetz</title></svelte:head>
<h1 class="text-3xl font-semibold tracking-tight">Einstellungen</h1>

<div class="mt-6 grid max-w-2xl gap-4">
	<section class="card p-5 sm:p-6">
		<h2 class="section-title">Anzeige auf diesem Gerät</h2>
		<fieldset class="mt-4">
			<legend class="mb-2 text-soft">Farben</legend>
			<div class="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1">
				{#each themes as theme (theme.id)}
					<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
						<input class="sr-only" type="radio" name="theme" value={theme.id} checked={data.theme === theme.id} onchange={() => setTheme(theme.id)} />
						{theme.label}
					</label>
				{/each}
			</div>
		</fieldset>
		<label class="mt-5 flex min-h-11 items-center justify-between gap-4">
			<span>
				<span class="block font-medium">Technik-Ansicht</span>
				<span class="block text-sm text-soft">Zeigt mehr Werte, zum Beispiel CPU und RAM auf den Karten.</span>
			</span>
			<input class="size-6 shrink-0 accent-ink" type="checkbox" checked={data.tech} onchange={(event) => setTech(event.currentTarget.checked)} />
		</label>
	</section>

	<section class="card p-5 sm:p-6">
		<h2 class="section-title">Warnung beim Speicher</h2>
		<form method="POST" action="?/poolLimit" class="mt-3" {@attach fromAction(enhance, () => keepValues)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<label for="poolLimit" class="text-soft">Ab diesem Füllstand warnt die App und startet keine Updates (50 bis 95 %)</label>
			<div class="mt-2 flex gap-2">
				<input id="poolLimit" class="field max-w-28" type="number" inputmode="numeric" name="poolLimit" min="50" max="95" required defaultValue={data.poolLimit} />
				<button class="btn btn-main">Speichern</button>
			</div>
			<p class="mt-2 min-h-6" role="status">
				{#if form && 'message' in form}<span class="text-bad">{form.message}</span>{:else if form && 'saved' in form}Gespeichert.{/if}
			</p>
		</form>
	</section>

	<section class="card p-5 sm:p-6">
		<h2 class="section-title">Backup vor einem Update</h2>
		{#if data.backupTargets.length === 0}
			<p class="mt-2 text-soft">In Proxmox ist kein Speicher für Backups eingerichtet.</p>
		{:else}
			<form method="POST" action="?/backupStorage" class="mt-3" {@attach fromAction(enhance, () => keepValues)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<label for="backupStorage" class="text-soft">Speicher für Dienste, die mit „Backup“ gesichert werden</label>
				<div class="mt-2 flex gap-2">
					<select id="backupStorage" class="field max-w-72" name="backupStorage" required>
						{#if !data.backupStorage && data.backupTargets.length > 1}<option value="">Bitte wählen</option>{/if}
						{#each data.backupTargets as name (name)}<option value={name} selected={name === data.backupStorage}>{name}</option>{/each}
					</select>
					<button class="btn btn-main">Speichern</button>
				</div>
				<p class="mt-2 min-h-6" role="status">
					{#if form && 'storageMessage' in form}<span class="text-bad">{form.storageMessage}</span>{:else if form && 'storageSaved' in form}Gespeichert.{/if}
				</p>
			</form>
		{/if}
	</section>

	<section class="card p-5 sm:p-6">
		<h2 class="section-title">Snapshots nach einem Update</h2>
		<form method="POST" action="?/snapshotDays" class="mt-3" {@attach fromAction(enhance, () => keepValues)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<label for="snapshotDays" class="text-soft">Nach so vielen Tagen löscht die App sie (1 bis 90). Deine eigenen Snapshots bleiben immer.</label>
			<div class="mt-2 flex gap-2">
				<input id="snapshotDays" class="field max-w-28" type="number" inputmode="numeric" name="snapshotDays" min="1" max="90" required defaultValue={data.snapshotDays} />
				<button class="btn btn-main">Speichern</button>
			</div>
			<p class="mt-2 min-h-6" role="status">
				{#if form && 'daysMessage' in form}<span class="text-bad">{form.daysMessage}</span>{:else if form && 'daysSaved' in form}Gespeichert.{/if}
			</p>
		</form>
	</section>

	<section class="card flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
		<div>
			<h2 class="section-title">Konto</h2>
			<p class="text-soft">Angemeldet als {data.userName}</p>
		</div>
		<form method="POST" action={resolve('/(app)/abmelden')}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<button class="btn">Abmelden</button>
		</form>
	</section>
</div>
