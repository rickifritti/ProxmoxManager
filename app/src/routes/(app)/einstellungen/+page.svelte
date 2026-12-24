<script lang="ts">
	import Bell from '@lucide/svelte/icons/bell';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import SelfUpdateRow from '#lib/components/SelfUpdateRow.svelte';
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

	const helperWarns = $derived(data.helpers.ok && data.helpers.value.hosts.some(({ state }) => state === 'outdated' || state === 'problem'));
	const notifyState = $derived(!data.notify.enabled ? 'Aus' : data.notify.tested ? 'An' : 'Noch nicht fertig eingerichtet');

	/** Each number is saved on its own, as soon as it has changed. */
	const limits = $derived([
		{
			name: 'poolLimit', label: 'Speicher ist knapp ab', hint: 'Dann warnt die App und startet keine Updates', unit: '%', value: data.poolLimit,
			error: form && 'message' in form ? form.message : null, saved: Boolean(form && 'saved' in form)
		},
		{
			name: 'backupDays', label: 'Backup ist zu alt nach', hint: 'Dann wird die Ampel gelb', unit: 'Tagen', value: data.backupDays,
			error: form && 'backupMessage' in form ? form.backupMessage : null, saved: Boolean(form && 'backupSaved' in form)
		},
		{
			name: 'snapshotDays', label: 'Update-Snapshots löschen nach', hint: 'Deine eigenen Snapshots bleiben immer', unit: 'Tagen', value: data.snapshotDays,
			error: form && 'daysMessage' in form ? form.daysMessage : null, saved: Boolean(form && 'daysSaved' in form)
		}
	]);

	const themes = [
		{ id: 'auto', label: 'Automatisch' },
		{ id: 'light', label: 'Hell' },
		{ id: 'dark', label: 'Dunkel, Orange' },
		{ id: 'green', label: 'Dunkel, Grün' }
	];

	const views = $derived([
		{ name: 'tech', label: 'Technik-Ansicht', hint: 'Zeigt mehr Werte, zum Beispiel CPU und RAM auf den Karten', on: data.tech },
		{ name: 'expert', label: 'Profi-Ansicht', hint: 'Zeigt bei OS-Updates, welche Sicherheitslücken sie schließen. Dafür gehen Paketnamen und Versionen an OSV.dev.', on: data.expert }
	]);

	/** Display preferences only. They belong to this device, not to the account. */
	function remember(name: string, value: string) {
		document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=strict`;
	}
	function setTheme(theme: string) {
		remember('theme', theme);
		document.documentElement.dataset.theme = theme;
	}
	async function setView(name: string, on: boolean) {
		remember(name, on ? '1' : '0');
		await refreshAll();
	}
</script>

<svelte:head><title>Einstellungen · ProxmoxManager</title></svelte:head>

<div class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-semibold tracking-tight">Einstellungen</h1>

	<section class="mt-6" aria-labelledby="look">
		<h2 id="look" class="group-title">Anzeige auf diesem Gerät</h2>
		<div class="card divide-y divide-line">
			<fieldset class="px-5 py-4 sm:px-6">
				<legend class="float-left mb-2 w-full font-medium">Farben</legend>
				<div class="clear-both grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 sm:grid-cols-4">
					{#each themes as theme (theme.id)}
						<label class="grid min-h-11 place-items-center rounded-lg text-sm font-medium has-checked:bg-card has-focus-visible:outline-2">
							<input class="sr-only" type="radio" name="theme" value={theme.id} checked={data.theme === theme.id} onchange={() => setTheme(theme.id)} />
							{theme.label}
						</label>
					{/each}
				</div>
			</fieldset>
			{#each views as { name, label, hint, on } (name)}
				<label class="flex items-center justify-between gap-4 px-5 py-3 sm:px-6">
					<span>
						<span class="block font-medium">{label}</span>
						<span class="block text-sm text-soft">{hint}</span>
					</span>
					<input class="size-6 shrink-0 accent-accent" type="checkbox" checked={on} onchange={(event) => setView(name, event.currentTarget.checked)} />
				</label>
			{/each}
		</div>
	</section>

	<section class="mt-7" aria-labelledby="setup">
		<h2 id="setup" class="group-title">Einrichtung</h2>
		<div class="card divide-y divide-line overflow-hidden">
			{@render page(resolve('/(app)/einstellungen/benachrichtigungen'), Bell, 'Benachrichtigungen', notifyState, data.notify.enabled && !data.notify.tested)}
			{@render page(resolve('/(app)/einstellungen/update-helfer'), Update, 'Update-Helfer', helperText, helperWarns)}
		</div>
	</section>

	<section class="mt-7" aria-labelledby="limits">
		<h2 id="limits" class="group-title">Grenzwerte</h2>
		<div class="card divide-y divide-line">
			{#each limits as { name, label, hint, unit, value, error, saved } (name)}
				<form method="POST" action="?/{name}" class="px-5 py-3 sm:px-6" {@attach fromAction(enhance, () => keepValues)}>
					<input type="hidden" name="csrf" value={data.csrf} />
					<div class="flex items-center justify-between gap-4">
						<label for={name} class="min-w-0"><span class="block font-medium">{label}</span><span class="block text-sm text-soft">{hint}</span></label>
						<span class="flex shrink-0 items-center gap-2">
							<input id={name} class="field w-16 px-2 text-center" inputmode="numeric" autocomplete="off" maxlength="2" {name} required defaultValue={value} aria-describedby="{name}-status" aria-invalid={error ? 'true' : undefined} onchange={(event) => event.currentTarget.form?.requestSubmit()} />
							<span class="w-12 text-soft">{unit}</span>
						</span>
					</div>
					<p id="{name}-status" class="text-right text-sm" role="status">{#if error}<span class="text-bad">Nicht gespeichert. {error}</span>{:else if saved}<span class="text-good">Gespeichert.</span>{/if}</p>
				</form>
			{/each}
		</div>
	</section>

	<section class="mt-7" aria-labelledby="access">
		<h2 id="access" class="group-title">Zugang</h2>
		<div class="card divide-y divide-line">
			{#if data.hasCertificate}
				<details class="px-5 sm:px-6">
					<summary class="py-4 font-medium">Warnung im Browser loswerden</summary>
					<div class="pb-5">
						<p class="text-soft">Freiwillig und einmal pro Gerät. Danach gilt die Verbindung als sicher.</p>
						<ul class="mt-3 grid gap-1.5 text-soft">
							<li><strong class="font-medium text-ink">Mac:</strong> Datei doppelklicken, in der Schlüsselbundverwaltung „ProxmoxManager CA“ öffnen und unter „Vertrauen“ auf „Immer vertrauen“ stellen.</li>
							<li><strong class="font-medium text-ink">iPhone:</strong> In Safari laden und das Profil in den Einstellungen installieren. Danach unter Allgemein, Info, Zertifikatsvertrauenseinstellungen einschalten.</li>
						</ul>
						<a class="btn mt-4" href={resolve('/(app)/einstellungen/zertifikat')} data-sveltekit-reload>Zertifikat laden</a>
					</div>
				</details>
			{/if}
			<div class="flex items-center justify-between gap-4 px-5 py-3 sm:px-6">
				<p class="min-w-0 wrap-anywhere"><span class="text-soft">Angemeldet als</span> <span class="font-medium">{data.userName}</span></p>
				<form method="POST" action={resolve('/(app)/abmelden')}>
					<input type="hidden" name="csrf" value={data.csrf} />
					<button class="btn">Abmelden</button>
				</form>
			</div>
		</div>
	</section>

	{#if data.selfUpdate}
		<section class="mt-7" aria-labelledby="version">
			<h2 id="version" class="group-title">ProxmoxManager</h2>
			<SelfUpdateRow info={data.selfUpdate} csrf={data.csrf} />
		</section>
	{/if}
</div>

{#snippet page(href: string, Icon: typeof Bell, title: string, state: string, warns: boolean)}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller -->
	<a class="flex min-h-16 items-center gap-3 px-5 py-3 hover:bg-sunken/50 sm:px-6" {href}>
		<Icon size={20} class="shrink-0 text-soft" aria-hidden="true" />
		<span class="min-w-0 flex-1 items-center justify-between gap-4 sm:flex">
			<span class="block font-medium">{title}</span>
			<span class="block text-sm {warns ? 'text-warn' : 'text-soft'}">{state}</span>
		</span>
		<ChevronRight size={20} class="shrink-0 text-soft" aria-hidden="true" />
	</a>
{/snippet}
