<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import type { FormSubmit } from '#lib/forms.ts';
	import { t } from '#lib/i18n/index.ts';

	let { csrf, userName, min, onchanged }: { csrf: string; userName: string; min: number; onchanged: (message: string) => void } = $props();
	const { account, general } = t();
	const text = account.password;
	let dialog = $state<HTMLDialogElement>();
	let form = $state<HTMLFormElement>();
	let message = $state('');
	let sending = $state(false);

	function clear() {
		form?.reset();
		message = '';
	}

	const submit: FormSubmit = () => {
		sending = true;
		message = '';
		// Without "update", the answer never becomes part of the page.
		return async ({ result }) => {
			sending = false;
			if (result.type === 'success') {
				dialog?.close();
				onchanged(String(result.data?.done));
				// This device has a new session, so the page needs its new CSRF token.
				await refreshAll();
			} else message = result.type === 'failure' ? String(result.data?.message) : account.failed;
		};
	};
</script>

<button type="button" class="btn mt-4 max-sm:w-full" onclick={() => { onchanged(''); dialog?.showModal(); }}>{text.open} …</button>

<dialog bind:this={dialog} onclose={clear} class="floating m-auto w-[calc(100%-2rem)] max-w-md p-6" aria-labelledby="password-title">
	<h2 id="password-title" class="text-xl font-semibold">{text.open}</h2>
	<form bind:this={form} method="POST" action="?/password" class="mt-4 grid gap-4" {@attach fromAction(enhance, () => submit)}>
		<input type="hidden" name="csrf" value={csrf} />
		<!-- Tells password managers which entry to change -->
		<input class="hidden" type="text" autocomplete="username" value={userName} readonly />
		<label class="grid gap-1.5"><span class="text-soft">{account.currentPassword}</span>
			<input class="field" type="password" name="current" autocomplete="current-password" required maxlength="200" />
		</label>
		<label class="grid gap-1.5"><span class="text-soft">{text.next}</span>
			<input class="field" type="password" name="next" autocomplete="new-password" required maxlength="200" aria-describedby="password-hint" />
			<span id="password-hint" class="text-sm text-soft">{text.hint(min)}</span>
		</label>
		<label class="grid gap-1.5"><span class="text-soft">{text.again}</span>
			<input class="field" type="password" name="again" autocomplete="new-password" required maxlength="200" />
		</label>
		<p class="min-h-6 text-bad" role="alert">{message}</p>
		<div class="grid grid-cols-2 gap-3">
			<button type="button" class="btn" onclick={() => dialog?.close()}>{general.cancel}</button>
			<button class="btn btn-main" disabled={sending}>{text.save}</button>
		</div>
	</form>
</dialog>
