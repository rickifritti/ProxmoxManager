<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import BrandRing from '#lib/components/BrandRing.svelte';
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
<main class="backdrop mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
	<div class="mb-8 flex flex-col items-center gap-5">
		<BrandRing />
		<p class="text-3xl font-semibold tracking-tight">Proxmox<span class="text-accent">Manager</span></p>
	</div>

	<section class="card lit p-6 sm:p-7" style:--glow="var(--lamp)" aria-labelledby="title">
		<h1 id="title" class="text-xl font-semibold tracking-tight">{text.title}</h1>

		{#if data.needsUser}
			<p class="mt-4 rounded-xl bg-warn-bg p-4 text-warn">
				{text.noUser}
				<code class="mt-1 block font-mono">npm run set-password</code>
			</p>
		{/if}
		{#if data.demo}
			<p class="mt-3 text-sm text-soft">
				{text.demo} {text.name} <strong class="text-ink">{data.demo.name}</strong>, {text.password}
				<strong class="text-ink">{data.demo.password}</strong>.
			</p>
		{/if}

		<form method="POST" class="mt-5 grid gap-4" {@attach fromAction(enhance, () => submit)}>
			<label class="grid gap-1.5">
				<span class="font-medium">{text.name}</span>
				<input class="field" name="name" autocomplete="username" autocapitalize="none" required value={form?.name ?? ''} />
			</label>
			<label class="grid gap-1.5">
				<span class="font-medium">{text.password}</span>
				<input class="field" name="password" type="password" autocomplete="current-password" required />
			</label>
			{#if form?.message}<p class="text-bad" role="alert">{form.message}</p>{/if}
			<button class="btn btn-main mt-1" disabled={busy}>{busy ? text.busy : text.submit}</button>
		</form>
	</section>
</main>
