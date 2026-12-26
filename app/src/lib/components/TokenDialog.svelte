<script lang="ts">
	import Key from '@lucide/svelte/icons/key-round';
	import { onDestroy } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { t } from '#lib/i18n/index.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import CommandBox from './CommandBox.svelte';

	let { csrf }: { csrf: string } = $props();
	const text = t().agent.token;
	const { close, cancel } = t().general;
	const SECONDS = 30;
	let dialog = $state<HTMLDialogElement>();
	/** Lives only here, and only while the window is open */
	let token = $state<string | null>(null);
	let left = $state(0);
	let message = $state('');
	let sending = $state(false);
	let timer: ReturnType<typeof setInterval> | undefined;

	function clear() {
		clearInterval(timer);
		token = null;
		message = '';
	}
	onDestroy(clear);

	const submit: FormSubmit = ({ formElement }) => {
		sending = true;
		message = '';
		// Without "update", the answer never becomes part of the page.
		return ({ result }) => {
			sending = false;
			formElement.reset();
			if (!dialog?.open) return;
			if (result.type === 'success' && typeof result.data?.token === 'string') {
				token = result.data.token;
				left = SECONDS;
				timer = setInterval(() => {
					left -= 1;
					if (left <= 0) dialog?.close();
				}, 1_000);
			} else message = result.type === 'failure' ? String(result.data?.message) : text.failed;
		};
	};
</script>

<button type="button" class="btn" onclick={() => dialog?.showModal()}><Key size={18} aria-hidden="true" />{text.open} …</button>

<dialog bind:this={dialog} onclose={clear} class="floating m-auto w-[calc(100%-2rem)] max-w-md p-6" aria-labelledby="token-title">
	<h2 id="token-title" class="text-xl font-semibold">{text.title}</h2>
	{#if token}
		<p class="mt-2 text-soft">{text.use}</p>
		<CommandBox command={token} label={text.label} wrap />
		<p class="mt-3 text-sm text-soft">{text.closes(left)}</p>
		<button type="button" class="btn mt-4 w-full" onclick={() => dialog?.close()}>{close}</button>
	{:else}
		<p class="mt-2 text-soft">{text.secret}</p>
		<form method="POST" action="?/token" class="mt-4" {@attach fromAction(enhance, () => submit)}>
			<input type="hidden" name="csrf" value={csrf} />
			<label class="grid gap-1.5"><span class="text-soft">{text.password}</span>
				<input class="field" type="password" name="password" autocomplete="current-password" required maxlength="200" />
			</label>
			<p class="mt-2 min-h-6 text-bad" role="alert">{message}</p>
			<div class="mt-2 grid grid-cols-2 gap-3">
				<button type="button" class="btn" onclick={() => dialog?.close()}>{cancel}</button>
				<button class="btn btn-main" disabled={sending}>{text.show}</button>
			</div>
		</form>
	{/if}
</dialog>
