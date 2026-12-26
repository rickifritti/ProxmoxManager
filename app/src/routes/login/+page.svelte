<script lang="ts">
	import House from '@lucide/svelte/icons/house-wifi';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { t } from '#lib/i18n/index.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const text = t().login;
	let busy = $state(false);

	const submit: FormSubmit = () => {
		busy = true;
		return async ({ update }) => {
			await update({ reset: false });
			busy = false;
		};
	};
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>
<main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
	<div class="mb-6 self-start rounded-2xl bg-accent p-3 text-on-accent"><House size={28} /></div>
	<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>

	{#if data.needsUser}
		<p class="mt-4 rounded-xl bg-warn-bg p-4 text-warn">
			{text.noUser}
			<code class="mt-1 block font-mono">npm run set-password</code>
		</p>
	{/if}
	{#if data.demo}
		<p class="mt-4 rounded-xl bg-sunken p-4">
			{text.demo} {text.name} <strong>{data.demo.name}</strong>, {text.password}
			<strong>{data.demo.password}</strong>.
		</p>
	{/if}

	<form
		method="POST"
		class="mt-6 grid gap-4"
		{@attach fromAction(enhance, () => submit)}
	>
		<label class="grid gap-1.5">
			<span class="font-medium">{text.name}</span>
			<input class="field" name="name" autocomplete="username" autocapitalize="none" required value={form?.name ?? ''} />
		</label>
		<label class="grid gap-1.5">
			<span class="font-medium">{text.password}</span>
			<input class="field" name="password" type="password" autocomplete="current-password" required />
		</label>
		{#if form?.message}<p class="text-bad" role="alert">{form.message}</p>{/if}
		<button class="btn btn-main" disabled={busy}>{busy ? text.busy : text.submit}</button>
	</form>
</main>
