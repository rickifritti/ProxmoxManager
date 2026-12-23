<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Send from '@lucide/svelte/icons/send';
	import { onMount, untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import CommandBox from '#lib/components/CommandBox.svelte';
	import { formatMoment } from '#lib/format.ts';
	import { keepValues, type FormSubmit } from '#lib/forms.ts';
	import { DEFAULT_SERVER, notifyKinds, notifyText } from '#lib/notifications.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const { settings, log, sends } = $derived(data.notify);
	let quiet = $state(untrack(() => data.notify.settings.quiet !== null));
	let sending = $state(false);
	/** The clock of the person who fills this in, not that of the container */
	let zone = $state('');
	onMount(() => (zone = Intl.DateTimeFormat().resolvedOptions().timeZone));

	const test: FormSubmit = () => {
		sending = true;
		return async ({ update }) => {
			await update({ reset: false });
			sending = false;
		};
	};
	const renew: FormSubmit = ({ cancel }) => {
		if (!confirm('Das alte Thema bekommt dann nichts mehr. Du musst das neue in ntfy abonnieren.')) cancel();
	};
</script>

<svelte:head><title>Benachrichtigungen · ProxmoxManager</title></svelte:head>

<div class="mx-auto max-w-3xl">
	<a href={resolve('/(app)/einstellungen')} class="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-soft hover:bg-sunken">
		<ArrowLeft size={18} aria-hidden="true" />Einstellungen
	</a>
	<h1 class="text-3xl font-semibold tracking-tight">Benachrichtigungen</h1>
	<p class="mt-1 text-soft">Dein iPhone meldet sich, wenn dich etwas braucht, auch unterwegs. Das läuft über die kostenlose App ntfy, ohne Konto.</p>
	{#if !sends}<p class="mt-4 rounded-xl bg-sunken p-3">In der Demo wird nichts verschickt. Unter „Zuletzt verschickt“ siehst du, was ankäme.</p>{/if}

	{#if !settings.enabled}
		<section class="card mt-6 p-5 sm:p-6">
			<h2 class="section-title">Gut zu wissen</h2>
			<ul class="mt-2 grid list-disc gap-1.5 pl-5 text-soft">
				<li>Die Nachrichten laufen über den Server ntfy.sh. Darin stehen Namen wie „Paperless läuft nicht“, aber keine Passwörter und Logs.</li>
				<li>Du kannst die Namen auch weglassen.</li>
				<li>An deinem Router musst du nichts öffnen.</li>
			</ul>
			<form method="POST" action="?/on" class="mt-5" {@attach fromAction(enhance, () => keepValues)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<button class="btn btn-main">Einschalten</button>
			</form>
		</section>
	{:else}
		<section class="card mt-4 p-5 sm:p-6" aria-labelledby="setup">
			<h2 id="setup" class="section-title">{settings.tested ? 'Auf einem weiteren Gerät einrichten' : 'iPhone einrichten'}</h2>
			<ol class="mt-3 grid grid-cols-1 gap-5">
				<li>
					<p class="font-medium">1. App „ntfy“ laden</p>
					<p class="text-sm text-soft">Im <a class="underline underline-offset-4" href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noreferrer">App Store</a> kostenlos. Erlaube ihr Mitteilungen.</p>
				</li>
				<li>
					<p class="font-medium">2. Dieses Thema abonnieren</p>
					<p class="text-sm text-soft">In ntfy auf das Plus tippen und das Thema einfügen.{settings.server === DEFAULT_SERVER ? '' : ` Als Server trägst du ${settings.server} ein.`} Es ist geheim: Wer es kennt, kann mitlesen.</p>
					<CommandBox command={settings.topic} label="Thema" wrap />
				</li>
				<li>
					<p class="font-medium">3. Testen</p>
					<p class="text-sm text-soft">{settings.tested ? 'Die Nachricht geht an alle Geräte mit diesem Thema.' : 'Erst danach verschickt ProxmoxManager Meldungen.'}</p>
					<form method="POST" action="?/test" class="mt-2 flex flex-wrap items-center gap-3" {@attach fromAction(enhance, () => test)}>
						<input type="hidden" name="csrf" value={data.csrf} />
						<button class="btn {settings.tested ? '' : 'btn-main'}" disabled={sending}><Send size={18} aria-hidden="true" />Testnachricht senden</button>
						<p role="status">
							{#if form && 'testMessage' in form}<span class="text-bad">{form.testMessage}</span>{:else if form && 'sent' in form}{sends ? 'Verschickt. Kommt nichts an, vergleiche das Thema in ntfy.' : 'In der Demo nur so getan.'}{/if}
						</p>
					</form>
					<details class="mt-2">
						<summary class="py-2.5 text-sm text-soft">Kein Push auf dem iPhone?</summary>
						<p class="text-sm text-soft">Steht die Nachricht in ntfy, aber das iPhone bleibt still, ist das ein bekanntes Problem von ntfy. Probiere der Reihe nach:</p>
						<ul class="mt-1 grid list-disc gap-1 pl-5 text-sm text-soft">
							<li>In den iPhone-Einstellungen bei ntfy „Mitteilungen“ und „Hintergrundaktualisierung“ aus- und wieder einschalten.</li>
							<li>Das Thema in ntfy löschen und neu hinzufügen.</li>
							<li>Bei AdGuard oder Pi-hole ntfy.sh freigeben.</li>
							<li>ntfy löschen und neu laden.</li>
						</ul>
						<p class="mt-1 text-sm text-soft">Sperre das iPhone und sende dann eine Testnachricht.</p>
					</details>
				</li>
			</ol>
		</section>

		<form method="POST" action="?/save" class="card mt-4 grid gap-6 p-5 sm:p-6" {@attach fromAction(enhance, () => keepValues)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<input type="hidden" name="zone" value={zone} />
			<fieldset>
				<legend class="section-title">Wann du eine Nachricht bekommst</legend>
				<div class="mt-2 divide-y divide-line">
					{#each notifyKinds as kind (kind)}
						{@render option('kind', kind, notifyText[kind].label, notifyText[kind].hint, settings.kinds.includes(kind))}
					{/each}
				</div>
			</fieldset>
			<fieldset>
				<legend class="section-title">Wie sie aussieht</legend>
				<div class="mt-2 divide-y divide-line">
					{@render option('recovered', 'on', 'Auch melden, wenn etwas behoben ist', 'Sonst meldet sich jedes Problem nur einmal', settings.recovered)}
					{@render option('neutral', 'on', 'Namen weglassen', 'Dann steht dort nur „Ein Dienst braucht dich“', settings.neutral)}
					{@render option('link', 'on', 'Antippen öffnet ProxmoxManager', 'Geht nur im Heimnetz oder mit VPN. Die Adresse dieser Seite wird dafür mitgeschickt', settings.link !== null)}
				</div>
			</fieldset>
			<fieldset>
				<legend class="section-title">Ruhezeit</legend>
				<label class="mt-2 flex min-h-14 items-center justify-between gap-4">
					<span><span class="block font-medium">Nachts still sein</span><span class="block text-sm text-soft">Was dann noch offen ist, kommt danach in einer Nachricht</span></span>
					<input class="size-6 shrink-0 accent-accent" type="checkbox" name="quiet" bind:checked={quiet} />
				</label>
				{#if quiet}
					<div class="mt-2 grid max-w-sm grid-cols-2 gap-3">
						<label class="grid gap-1.5"><span class="text-soft">Von</span><input class="field" type="time" name="from" required defaultValue={settings.quiet?.from ?? '22:00'} /></label>
						<label class="grid gap-1.5"><span class="text-soft">Bis</span><input class="field" type="time" name="to" required defaultValue={settings.quiet?.to ?? '07:00'} /></label>
					</div>
				{/if}
			</fieldset>
			<details open={settings.server !== DEFAULT_SERVER}>
				<summary class="py-2.5 text-soft">Eigener ntfy-Server</summary>
				<label class="grid gap-1.5"><span class="text-sm text-soft">Nur, wenn du selbst einen betreibst. Danach neu testen.</span>
					<input class="field" name="server" inputmode="url" autocomplete="off" spellcheck="false" required defaultValue={settings.server} aria-label="Adresse des ntfy-Servers" />
				</label>
			</details>
			<div class="flex flex-wrap items-center gap-3">
				<button class="btn btn-main">Speichern</button>
				<p role="status">{#if form && 'message' in form}<span class="text-bad">{form.message}</span>{:else if form && 'saved' in form}Gespeichert.{/if}</p>
			</div>
		</form>

		<section class="card mt-4 p-5 sm:p-6" aria-labelledby="log">
			<h2 id="log" class="section-title">Zuletzt verschickt</h2>
			{#if log.length === 0}
				<p class="mt-2 text-soft">Noch nichts.</p>
			{:else}
				<ul class="mt-2 divide-y divide-line">
					{#each log as entry, index (index)}
						<li class="py-3">
							<p class="flex flex-wrap items-baseline justify-between gap-x-3"><span class="font-medium wrap-anywhere">{entry.title}</span><span class="text-sm text-soft">{formatMoment(entry.at)}</span></p>
							<p class="text-soft whitespace-pre-line wrap-anywhere">{entry.text}</p>
							{#if entry.error}<p class="mt-1 text-bad">Nicht verschickt. {entry.error}</p>{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="mt-8 text-sm text-soft">
			<h2 class="font-medium text-ink">Grenzen</h2>
			<p class="mt-1">Fällt der Host mit ProxmoxManager aus oder zu Hause das Internet, kommt keine Nachricht.</p>
		</section>
		<div class="mt-5 flex flex-wrap gap-3">
			<form method="POST" action="?/off" {@attach fromAction(enhance, () => keepValues)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<button class="btn">Ausschalten</button>
			</form>
			<form method="POST" action="?/renew" {@attach fromAction(enhance, () => renew)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<button class="btn">Neues Thema erzeugen …</button>
			</form>
		</div>
	{/if}
</div>

{#snippet option(name: string, value: string, label: string, hint: string, checked: boolean)}
	<label class="flex min-h-14 items-center justify-between gap-4 py-2">
		<span><span class="block font-medium">{label}</span><span class="block text-sm text-soft">{hint}</span></span>
		<input class="size-6 shrink-0 accent-accent" type="checkbox" {name} {value} defaultChecked={checked} />
	</label>
{/snippet}
