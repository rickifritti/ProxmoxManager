<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { t } from '#lib/i18n/index.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const text = t().login;
	let busy = $state(false);
	/** Phones show only digits for the code of the app, but recovery codes also have letters. */
	let recovery = $state(false);
	const focus = (field: HTMLElement) => field.focus();

	const submit: FormSubmit = () => {
		busy = true;
		return async ({ update }) => {
			// Also after a refusal: the time for the code may be over.
			await update({ reset: false, invalidateAll: true });
			busy = false;
		};
	};
</script>

<svelte:head><title>{data.needsCode ? text.code.title : text.title} · Undryx Server</title></svelte:head>
<main class="backdrop mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
	<div class="mb-9 flex flex-col items-center text-center">
		<p class="relative w-64 sm:w-72">
			<Wordmark label="Undryx" />
			<span class="absolute right-0 -bottom-1 text-lg leading-none font-medium text-soft">Server</span>
		</p>
		<p class="mt-5 text-lg text-soft text-balance">{text.slogan}</p>
	</div>

	<section class="card lit p-6 sm:p-7" style:--glow="var(--lamp)" aria-labelledby="title">
		<h1 id="title" class="text-xl font-semibold tracking-tight">{data.needsCode ? text.code.title : text.title}</h1>

		{#if data.needsCode}
			<form method="POST" action="?/code" class="mt-3 grid gap-4" {@attach fromAction(enhance, () => submit)}>
				<p class="text-soft">{recovery ? text.code.aboutRecovery : text.code.about}</p>
				{#key recovery}
					<label class="grid gap-1.5">
						<span class="font-medium">{recovery ? text.code.recovery : text.code.label}</span>
						<input class="field font-mono tracking-widest" name="code" autocomplete={recovery ? 'off' : 'one-time-code'} inputmode={recovery ? 'text' : 'numeric'} autocapitalize="characters" spellcheck="false" maxlength="40" required {@attach focus} />
					</label>
				{/key}
				{#if form?.message}<p class="text-bad" role="alert">{form.message}</p>{/if}
				<button class="btn btn-main mt-1" disabled={busy}>{busy ? text.busy : text.submit}</button>
			</form>
			<div class="mt-3 flex flex-wrap justify-between gap-x-4 text-sm text-soft">
				<button type="button" class="min-h-11 underline decoration-line underline-offset-4 hover:decoration-soft" onclick={() => (recovery = !recovery)}>{recovery ? text.code.usePhone : text.code.useRecovery}</button>
				<form method="POST" action="?/back" {@attach fromAction(enhance)}>
					<button class="min-h-11 underline decoration-line underline-offset-4 hover:decoration-soft">{text.code.back}</button>
				</form>
			</div>
		{:else}
			{#if data.needsUser}
				<p class="mt-4 rounded-xl bg-warn-bg p-4 text-warn">
					{text.noUser}
					<code class="mt-1 block font-mono">npm run set-password</code>
				</p>
			{/if}
			{#if data.unused}<p class="mt-3 rounded-xl bg-sunken p-4" role="status">{text.unused}</p>{/if}
			{#if data.demo}
				<p class="mt-3 text-sm text-soft">
					{text.demo} {text.name} <strong class="text-ink">{data.demo.name}</strong>, {text.password}
					<strong class="text-ink">{data.demo.password}</strong>.
				</p>
			{/if}

			<!-- defaultValue: with value, a name that was filled in before the scripts have loaded would be cleared. -->
			<form method="POST" action="?/password" class="mt-5 grid gap-4" {@attach fromAction(enhance, () => submit)}>
				<label class="grid gap-1.5">
					<span class="font-medium">{text.name}</span>
					<input class="field" name="name" autocomplete="username" autocapitalize="none" required defaultValue={form?.name ?? ''} />
				</label>
				<label class="grid gap-1.5">
					<span class="font-medium">{text.password}</span>
					<input class="field" name="password" type="password" autocomplete="current-password" required />
				</label>
				{#if form?.message}<p class="text-bad" role="alert">{form.message}</p>{/if}
				<button class="btn btn-main mt-1" disabled={busy}>{busy ? text.busy : text.submit}</button>
			</form>
		{/if}
	</section>
</main>
