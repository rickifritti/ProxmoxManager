<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Send from '@lucide/svelte/icons/send';
	import { onMount, untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { languageList, t } from '#lib/i18n/index.ts';
	import CommandBox from '#lib/components/CommandBox.svelte';
	import PushPreview from '#lib/components/PushPreview.svelte';
	import { formatDay, formatMoment } from '#lib/format.ts';
	import { keepValues, type FormSubmit } from '#lib/forms.ts';
	import { DEFAULT_SERVER, notifyKinds } from '#lib/notifications.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const text = t().notify;
	const { setup, silent, options } = text;
	const stores = [
		{ name: 'App Store', href: 'https://apps.apple.com/app/ntfy/id1625396347' },
		{ name: 'Google Play', href: 'https://play.google.com/store/apps/details?id=io.heckel.ntfy' },
		{ name: 'F-Droid', href: 'https://f-droid.org/packages/io.heckel.ntfy/' }
	];
	const { settings, log, sends, phones, keyId, relay, possible, active } = $derived(data.notify);
	let quiet = $state(untrack(() => data.notify.settings.quiet !== null));
	const savedLanguage = $derived(settings.language);
	/** The page refreshes on its own. That must not undo what has been chosen, only a new saved value does. */
	let pushLanguage = $derived(savedLanguage);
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
		if (!confirm(text.confirmRenew)) cancel();
	};
	const removeKey: FormSubmit = ({ cancel }) => {
		if (!confirm(relay ? text.phone.ownKey.confirmRemove : text.phone.key.confirmRemove)) cancel();
	};
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>

<div>
	<a href={resolve('/(app)/einstellungen')} class="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-soft hover:bg-sunken">
		<ArrowLeft size={18} aria-hidden="true" />{t().settings.title}
	</a>
	<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>
	<p class="mt-1 text-soft">{text.about}</p>
	{#if !sends}<p class="mt-4 rounded-xl bg-sunken p-3">{text.demo}</p>{/if}

	{#if !settings.enabled}
		<section class="card lit mt-6 flex flex-col items-center gap-x-10 gap-y-7 p-5 sm:p-8 md:flex-row" style:--glow="var(--lamp)">
			<div class="flex-1">
				<h2 class="section-title">{text.good.title}</h2>
				<ul class="mt-2 grid list-disc gap-1.5 pl-5 text-soft">
					<li>{text.good.server}</li>
					<li>{text.good.names}</li>
					<li>{text.good.router}</li>
				</ul>
				<form method="POST" action="?/on" class="mt-5" {@attach fromAction(enhance, () => keepValues)}>
					<input type="hidden" name="csrf" value={data.csrf} />
					<button class="btn btn-main max-sm:w-full">{text.on}</button>
				</form>
			</div>
			<PushPreview />
		</section>
	{:else}
		<section class="card mt-4 p-5 sm:p-6" aria-labelledby="setup">
			<h2 id="setup" class="section-title">{settings.tested ? setup.another : setup.first}</h2>
			<ol class="mt-3 grid grid-cols-1 gap-5">
				<li>
					<p class="font-medium">1. {setup.load}</p>
					<p class="text-sm text-soft">{setup.loadFrom}</p>
					<p class="mt-2 flex flex-wrap gap-2">
						{#each stores as { name, href } (name)}
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external address -->
							<a class="btn" {href} target="_blank" rel="noreferrer">{name} <ExternalLink size={16} class="text-soft" aria-hidden="true" /></a>
						{/each}
					</p>
				</li>
				<li>
					<p class="font-medium">2. {setup.subscribe}</p>
					<p class="text-sm text-soft">{setup.paste} {settings.server === DEFAULT_SERVER ? '' : `${setup.server(settings.server)} `}{setup.secret}</p>
					<CommandBox command={settings.topic} label={setup.topic} wrap />
				</li>
				<li>
					<p class="font-medium">3. {setup.test}</p>
					<p class="text-sm text-soft">{settings.tested ? setup.testAll : setup.testFirst}</p>
					<form method="POST" action="?/test" class="mt-2 flex flex-wrap items-center gap-3" {@attach fromAction(enhance, () => test)}>
						<input type="hidden" name="csrf" value={data.csrf} />
						<button class="btn {settings.tested ? '' : 'btn-main'}" disabled={sending}><Send size={18} aria-hidden="true" />{setup.send}</button>
						<p role="status">
							{#if form && 'testMessage' in form}<span class="text-bad">{form.testMessage}</span>{:else if form && 'sent' in form}{sends ? setup.sent : setup.pretended}{/if}
						</p>
					</form>
					<details class="mt-2">
						<summary class="fold py-2.5 text-sm text-soft">{silent.title}</summary>
						<p class="text-sm text-soft">{silent.about}</p>
						<ul class="mt-1 grid list-disc gap-1 pl-5 text-sm text-soft">
							<li>{silent.switches}</li>
							<li>{silent.topic}</li>
							<li>{silent.blocker}</li>
							<li>{silent.app}</li>
						</ul>
						<p class="mt-1 text-sm text-soft">{silent.then}</p>
					</details>
				</li>
			</ol>
		</section>
	{/if}

	{@render phoneApp()}

	{#if settings.enabled || active}
		<form method="POST" action="?/save" class="card mt-4 grid gap-6 p-5 sm:p-6" {@attach fromAction(enhance, () => keepValues)}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<input type="hidden" name="zone" value={zone} />
			<fieldset>
				<legend class="section-title">{text.when}</legend>
				<div class="mt-2 divide-y divide-line">
					{#each notifyKinds as kind (kind)}
						{@render option('kind', kind, text.kinds[kind].label, text.kinds[kind].hint, settings.kinds.includes(kind))}
					{/each}
				</div>
			</fieldset>
			<fieldset>
				<legend class="section-title">{text.look}</legend>
				<div class="mt-2 divide-y divide-line">
					<div class="flex min-h-14 items-center justify-between gap-4 py-2">
						<label for="push-language"><span class="block font-medium">{options.language.label}</span><span class="block text-sm text-soft">{options.language.hint}</span></label>
						<select id="push-language" name="language" class="field w-auto shrink-0" bind:value={pushLanguage}>
							{#each languageList as { id, name } (id)}<option value={id} lang={id}>{name}</option>{/each}
						</select>
					</div>
					{@render option('recovered', 'on', options.recovered.label, options.recovered.hint, settings.recovered)}
					{@render option('neutral', 'on', options.neutral.label, options.neutral.hint, settings.neutral)}
					{@render option('link', 'on', options.link.label, options.link.hint, settings.link !== null)}
				</div>
			</fieldset>
			<fieldset>
				<legend class="section-title">{text.quiet.title}</legend>
				<label class="mt-2 flex min-h-14 items-center justify-between gap-4">
					<span><span class="block font-medium">{text.quiet.label}</span><span class="block text-sm text-soft">{text.quiet.hint}</span></span>
					<input class="switch" type="checkbox" name="quiet" bind:checked={quiet} />
				</label>
				{#if quiet}
					<div class="mt-2 grid max-w-sm grid-cols-2 gap-3">
						<label class="grid gap-1.5"><span class="text-soft">{text.quiet.from}</span><input class="field" type="time" name="from" required defaultValue={settings.quiet?.from ?? '22:00'} /></label>
						<label class="grid gap-1.5"><span class="text-soft">{text.quiet.to}</span><input class="field" type="time" name="to" required defaultValue={settings.quiet?.to ?? '07:00'} /></label>
					</div>
				{/if}
			</fieldset>
			{#if !settings.enabled}<input type="hidden" name="server" value={settings.server} />{:else}<details open={settings.server !== DEFAULT_SERVER}>
				<summary class="fold py-2.5 text-soft">{text.server.title}</summary>
				<label class="grid gap-1.5"><span class="text-sm text-soft">{text.server.hint}</span>
					<input class="field" name="server" inputmode="url" autocomplete="off" spellcheck="false" required defaultValue={settings.server} aria-label={text.server.label} />
				</label>
			</details>{/if}
			<div class="flex flex-wrap items-center gap-3">
				<button class="btn btn-main">{text.save}</button>
				<p role="status">{#if form && 'message' in form}<span class="text-bad">{form.message}</span>{:else if form && 'saved' in form}{text.saved}{/if}</p>
			</div>
		</form>

		<section class="card mt-4 p-5 sm:p-6" aria-labelledby="log">
			<h2 id="log" class="section-title">{text.log.title}</h2>
			{#if log.length === 0}
				<p class="mt-2 text-soft">{text.log.empty}</p>
			{:else}
				<ul class="mt-2 divide-y divide-line">
					{#each log as entry, index (index)}
						<li class="py-3">
							<p class="flex flex-wrap items-baseline justify-between gap-x-3"><span class="font-medium wrap-anywhere">{entry.title}</span><span class="text-sm text-soft">{formatMoment(entry.at)}</span></p>
							<p class="text-soft whitespace-pre-line wrap-anywhere">{entry.text}</p>
							{#if entry.error}<p class="mt-1 text-bad">{text.log.notSent(entry.error)}</p>{:else if entry.partly}<p class="mt-1 text-warn">{text.log.partly(entry.partly)}</p>{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="mt-8 text-sm text-soft">
			<h2 class="font-medium text-ink">{text.limits.title}</h2>
			<p class="mt-1">{text.limits.text}</p>
		</section>
	{/if}
	{#if settings.enabled}
		<div class="mt-5 flex flex-wrap gap-3">
			<form method="POST" action="?/off" {@attach fromAction(enhance, () => keepValues)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<button class="btn">{text.off}</button>
			</form>
			<form method="POST" action="?/renew" {@attach fromAction(enhance, () => renew)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<button class="btn">{text.renew} …</button>
			</form>
		</div>
	{/if}
</div>

{#snippet phoneApp()}
	<section class="card mt-4 p-5 sm:p-6" aria-labelledby="phone-app">
		<h2 id="phone-app" class="section-title">{text.phone.title}</h2>
		<p class="mt-1 text-soft">{text.phone.about} {#if relay && keyId === null}{text.phone.relay}{/if}</p>
		{#if possible}
			{#if phones.length === 0}
				<p class="mt-3">{text.phone.empty}</p>
			{:else}
				<ul class="mt-2 divide-y divide-line">
					{#each phones as phone (phone.id)}
						<li class="flex min-h-14 items-center justify-between gap-4 py-2">
							<span><span class="block font-medium">{phone.name}</span><span class="block text-sm text-soft">{text.phone.since(formatDay(phone.addedAt))}</span></span>
							<form method="POST" action="?/forget" {@attach fromAction(enhance, () => keepValues)}>
								<input type="hidden" name="csrf" value={data.csrf} />
								<input type="hidden" name="id" value={phone.id} />
								<button class="btn" aria-label="{text.phone.remove}: {phone.name}">{text.phone.remove}</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		{#if keyId !== null}
			<form method="POST" action="?/noKey" class="mt-3 flex flex-wrap items-center justify-between gap-3" {@attach fromAction(enhance, () => removeKey)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<p class="text-sm text-soft">{text.phone.key.saved(keyId)}</p>
				<button class="btn">{text.phone.key.remove} …</button>
			</form>
		{:else}
			<details class="mt-2">
				<summary class="fold py-2.5 text-soft">{relay ? text.phone.ownKey.title : text.phone.key.title}</summary>
				<p class="text-sm text-soft">{relay ? text.phone.ownKey.about : text.phone.key.about}</p>
				<form method="POST" action="?/key" class="mt-3 grid gap-3" {@attach fromAction(enhance, () => keepValues)}>
					<input type="hidden" name="csrf" value={data.csrf} />
					<label class="grid gap-1.5"><span class="text-soft">{text.phone.key.file}</span>
						<textarea class="field font-mono text-sm" name="key" rows="5" autocomplete="off" spellcheck="false" required placeholder="-----BEGIN PRIVATE KEY-----"></textarea>
					</label>
					<div class="grid gap-3 sm:grid-cols-2">
						<label class="grid gap-1.5"><span class="text-soft">{text.phone.key.keyId}</span><input class="field" name="keyId" autocomplete="off" spellcheck="false" required maxlength="10" /></label>
						<label class="grid gap-1.5"><span class="text-soft">{text.phone.key.teamId}</span><input class="field" name="teamId" autocomplete="off" spellcheck="false" required maxlength="10" /></label>
					</div>
					<div class="flex flex-wrap items-center gap-3">
						<button class="btn">{text.phone.key.save}</button>
						{#if form && 'keyMessage' in form}<p role="status" class="text-bad">{form.keyMessage}</p>{/if}
					</div>
				</form>
			</details>
		{/if}
	</section>
{/snippet}

{#snippet option(name: string, value: string, label: string, hint: string, checked: boolean)}
	<label class="flex min-h-14 items-center justify-between gap-4 py-2">
		<span><span class="block font-medium">{label}</span><span class="block text-sm text-soft">{hint}</span></span>
		<input class="switch" type="checkbox" {name} {value} defaultChecked={checked} />
	</label>
{/snippet}
