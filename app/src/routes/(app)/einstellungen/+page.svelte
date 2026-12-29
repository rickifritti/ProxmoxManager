<script lang="ts">
	import Bell from '@lucide/svelte/icons/bell';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import Shield from '@lucide/svelte/icons/shield-check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import PhoneApp from '#lib/components/PhoneApp.svelte';
	import SelfUpdateRow from '#lib/components/SelfUpdateRow.svelte';
	import ThemePreview from '#lib/components/ThemePreview.svelte';
	import { keepValues } from '#lib/forms.ts';
	import { languageList, t } from '#lib/i18n/index.ts';
	import { themes, type Theme } from '#lib/theme.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const text = t().settings;

	/** For example "1 Update nötig, 1 nicht eingerichtet" */
	const helperText = $derived.by(() => {
		if (!data.helpers.ok) return text.helpers.commands;
		const { hosts } = data.helpers.value;
		const count = (...states: (typeof hosts)[number]['state'][]) => hosts.filter(({ state }) => states.includes(state)).length;
		const parts = [
			[count('outdated'), text.helpers.outdated],
			[count('missing'), text.helpers.missing],
			[count('problem'), text.helpers.problem],
			[count('offline'), text.helpers.offline]
		] as const;
		const open = parts.filter(([n]) => n > 0).map(([n, name]) => name(n));
		return open.join(', ') || (count('current') === hosts.length ? text.helpers.current : text.helpers.commands);
	});

	const helperWarns = $derived(data.helpers.ok && data.helpers.value.hosts.some(({ state }) => state === 'outdated' || state === 'problem'));
	const notifyState = $derived(data.notify.active ? text.notifications.on : data.notify.unfinished ? text.notifications.unfinished : text.notifications.off);

	/** Each number is saved on its own, as soon as it has changed. */
	const limits = $derived([
		{
			name: 'poolLimit', label: text.poolLimit.label, hint: text.poolLimit.hint, unit: text.percentUnit, value: data.poolLimit,
			error: form && 'message' in form ? form.message : null, saved: Boolean(form && 'saved' in form)
		},
		{
			name: 'backupDays', label: text.backupDays.label, hint: text.backupDays.hint, unit: text.daysUnit, value: data.backupDays,
			error: form && 'backupMessage' in form ? form.backupMessage : null, saved: Boolean(form && 'backupSaved' in form)
		},
		{
			name: 'snapshotDays', label: text.snapshotDays.label, hint: text.snapshotDays.hint, unit: text.daysUnit, value: data.snapshotDays,
			error: form && 'daysMessage' in form ? form.daysMessage : null, saved: Boolean(form && 'daysSaved' in form)
		}
	]);


	const views = $derived([
		{ name: 'tech', ...text.tech, on: data.tech },
		{ name: 'expert', ...text.expert, hint: data.notify.exploited ? `${text.expert.hint} ${text.expertPush}` : text.expert.hint, on: data.expert }
	]);

	/** Display preferences only. They belong to this device, not to the account. */
	function remember(name: string, value: string) {
		document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=strict`;
	}
	function setTheme(theme: Theme) {
		remember('theme', theme);
		document.documentElement.dataset.theme = theme;
	}
	/** The texts are chosen when a page loads, so it has to load again. */
	function setLanguage(language: string) {
		remember('language', language);
		location.reload();
	}
	async function setView(name: string, on: boolean) {
		remember(name, on ? '1' : '0');
		if (name === 'expert' && !on && data.notify.exploited) {
			const body = new FormData();
			body.set('csrf', data.csrf);
			await fetch('?/expertOff', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } }).catch(() => undefined);
		}
		await refreshAll();
	}
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>

<div>
	<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>

	<section class="mt-6" aria-labelledby="look">
		<h2 id="look" class="group-title">{text.device}</h2>
		<div class="card divide-y divide-line">
			<div class="flex items-center justify-between gap-4 px-5 py-3 sm:px-6">
				<label for="language" class="min-w-0"><span class="block font-medium">{text.language}</span><span class="block text-sm text-soft">{text.languageHint}</span></label>
				<select id="language" class="field w-auto shrink-0" value={data.language ?? 'auto'} onchange={(event) => setLanguage(event.currentTarget.value)}>
					<option value="auto">{text.languageAuto}</option>
					{#each languageList as { id, name } (id)}<option value={id} lang={id}>{name}</option>{/each}
				</select>
			</div>
			<fieldset class="px-5 py-4 sm:px-6">
				<legend class="float-left mb-2 w-full font-medium">{text.colors}</legend>
				<div class="clear-both grid grid-cols-3 gap-x-3 gap-y-4 lg:grid-cols-6">
					{#each themes as theme (theme)}
						<label class="grid cursor-pointer content-start gap-2 text-center text-xs font-medium text-soft has-checked:text-ink sm:text-sm">
							<input class="peer sr-only" type="radio" name="theme" value={theme} checked={data.theme === theme} onchange={() => setTheme(theme)} />
							<span class="block rounded-xl ring-accent ring-offset-2 ring-offset-card transition-shadow peer-checked:ring-2 peer-focus-visible:outline-2"><ThemePreview {theme} /></span>
							{text.themes[theme]}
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
					<input class="switch" type="checkbox" checked={on} onchange={(event) => setView(name, event.currentTarget.checked)} />
				</label>
			{/each}
		</div>
	</section>

	<section class="mt-7" aria-labelledby="setup">
		<h2 id="setup" class="group-title">{text.setup}</h2>
		<div class="card divide-y divide-line overflow-hidden">
			{@render page(resolve('/(app)/einstellungen/benachrichtigungen'), Bell, text.notifications.title, notifyState, data.notify.unfinished)}
			{@render page(resolve('/(app)/einstellungen/update-agent'), Update, text.helpers.title, helperText, helperWarns)}
		</div>
	</section>

	<section class="mt-7" aria-labelledby="report">
		<h2 id="report" class="group-title">{text.report}</h2>
		<div class="card overflow-hidden">{@render page(resolve('/(app)/bericht'), Shield, t().report.title, t().report.hint, false)}</div>
	</section>

	<section class="mt-7" aria-labelledby="limits">
		<h2 id="limits" class="group-title">{text.limits}</h2>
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
					<p id="{name}-status" class="text-right text-sm" role="status">{#if error}<span class="text-bad">{text.notSaved(error)}</span>{:else if saved}<span class="text-good">{text.saved}</span>{/if}</p>
				</form>
			{/each}
		</div>
	</section>

	{#if data.hasCertificate}
		<section class="mt-7" aria-labelledby="access">
			<h2 id="access" class="group-title">{text.access}</h2>
			<div class="card">
				<details class="px-5 sm:px-6">
					<summary class="fold py-4 font-medium">{text.certificate.title}</summary>
					<div class="pb-5">
						<p class="text-soft">{text.certificate.text}</p>
						<ul class="mt-3 grid gap-1.5 text-soft">
							{#each Object.entries(text.certificate.devices) as [device, how] (device)}
								<li><strong class="font-medium text-ink">{device}:</strong> {how}</li>
							{/each}
						</ul>
						<a class="btn mt-4" href={resolve('/(app)/einstellungen/zertifikat')} data-sveltekit-reload>{text.certificate.load}</a>
					</div>
				</details>
			</div>
		</section>
	{/if}

	<section class="mt-7" aria-labelledby="version">
		<h2 id="version" class="group-title">ProxmoxManager</h2>
		<div class="card divide-y divide-line">
			{#if data.selfUpdate}<SelfUpdateRow info={data.selfUpdate} csrf={data.csrf} />{/if}
			<PhoneApp info={data.phoneApp} csrf={data.csrf} error={form && 'keyMessage' in form ? (form.keyMessage ?? null) : null} />
		</div>
	</section>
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
