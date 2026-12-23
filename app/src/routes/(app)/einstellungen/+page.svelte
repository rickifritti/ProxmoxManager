<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { keepValues } from '#lib/forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** For example "1 Update nötig, 1 nicht eingerichtet" */
	const helperText = $derived.by(() => {
		if (!data.helpers.ok) return 'Befehle zum Einrichten und Aktualisieren';
		const { hosts } = data.helpers.value;
		const count = (...states: (typeof hosts)[number]['state'][]) => hosts.filter(({ state }) => states.includes(state)).length;
		const parts = [
			[count('outdated'), 'Update nötig'],
			[count('missing'), 'nicht eingerichtet'],
			[count('problem'), 'mit Problem'],
			[count('offline'), 'offline']
		] as const;
		const open = parts.filter(([n]) => n > 0).map(([n, text]) => `${n} ${text}`);
		return open.join(', ') || (count('current') === hosts.length ? 'Auf allen Hosts aktuell' : 'Befehle zum Einrichten und Aktualisieren');
	});

	const themes = [
		{ id: 'auto', label: 'Automatisch' },
		{ id: 'light', label: 'Hell' },
		{ id: 'dark', label: 'Dunkel, Orange' },
		{ id: 'green', label: 'Dunkel, Grün' }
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

<svelte:head><title>Einstellungen · ProxmoxManager</title></svelte:head>
<h1 class="text-3xl font-semibold tracking-tight">Einstellungen</h1>

<div class="mt-6 grid max-w-2xl gap-4">
	<section class="card p-5 sm:p-6">
		<h2 class="section-title">Anzeige auf diesem Gerät</h2>
		<fieldset class="mt-4">
			<legend class="mb-2 text-soft">Farben</legend>
			<div class="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 sm:grid-cols-4">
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
			<input class="size-6 shrink-0 accent-accent" type="checkbox" checked={data.tech} onchange={(event) => setTech(event.currentTarget.checked)} />
		</label>
	</section>

	<a class="card flex items-center justify-between gap-3 p-5 hover:bg-sunken/50 sm:px-6" href={resolve('/(app)/einstellungen/update-helfer')}>
		<span>
			<span class="section-title block">Update-Helfer</span>
			<span class="block text-soft">{helperText}</span>
		</span>
		<ChevronRight size={20} class="shrink-0 text-soft" aria-hidden="true" />
	</a>

	<a class="card flex items-center justify-between gap-3 p-5 hover:bg-sunken/50 sm:px-6" href={resolve('/(app)/einstellungen/benachrichtigungen')}>
		<span>
			<span class="section-title block">Benachrichtigungen</span>
			<span class="block text-soft">{!data.notify.enabled ? 'Aus' : data.notify.tested ? 'An, über ntfy' : 'Noch nicht fertig eingerichtet'}</span>
		</span>
		<ChevronRight size={20} class="shrink-0 text-soft" aria-hidden="true" />
	</a>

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
		<h2 class="section-title">Warnung bei Backups</h2>
		<form method="POST" action="?/backupDays" class="mt-3" {@attach fromAction(enhance, () => keepValues)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<label for="backupDays" class="text-soft">Nach so vielen Tagen ohne erfolgreiches Backup wird die Ampel gelb (1 bis 90)</label>
			<div class="mt-2 flex gap-2">
				<input id="backupDays" class="field max-w-28" type="number" inputmode="numeric" name="backupDays" min="1" max="90" required defaultValue={data.backupDays} />
				<button class="btn btn-main">Speichern</button>
			</div>
			<p class="mt-2 min-h-6" role="status">
				{#if form && 'backupMessage' in form}<span class="text-bad">{form.backupMessage}</span>{:else if form && 'backupSaved' in form}Gespeichert.{/if}
			</p>
		</form>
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

	{#if data.hasCertificate}
		<section class="card p-5 sm:p-6">
			<h2 class="section-title">Warnung im Browser loswerden</h2>
			<p class="mt-1 text-soft">Freiwillig und einmal pro Gerät. Danach gilt die Verbindung als sicher.</p>
			<ul class="mt-3 grid gap-1.5 text-soft">
				<li><strong class="font-medium text-ink">Mac:</strong> Datei doppelklicken, in der Schlüsselbundverwaltung „ProxmoxManager CA“ öffnen und unter „Vertrauen“ auf „Immer vertrauen“ stellen.</li>
				<li><strong class="font-medium text-ink">iPhone:</strong> In Safari laden und das Profil in den Einstellungen installieren. Danach unter Allgemein, Info, Zertifikatsvertrauenseinstellungen einschalten.</li>
			</ul>
			<a class="btn mt-4" href={resolve('/(app)/einstellungen/zertifikat')} data-sveltekit-reload>Zertifikat laden</a>
		</section>
	{/if}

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
