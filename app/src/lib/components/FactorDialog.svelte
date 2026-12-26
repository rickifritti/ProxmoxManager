<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import type { FormSubmit } from '#lib/forms.ts';
	import { t } from '#lib/i18n/index.ts';
	import CommandBox from './CommandBox.svelte';

	type Mode = 'setup' | 'renew' | 'off';
	interface Setup {
		secret: string;
		address: string;
		qr: { size: number; path: string };
	}

	let { csrf, userName }: { csrf: string; userName: string } = $props();
	const { account, general } = t();
	const text = account.factor;
	const asks = {
		setup: { title: text.setup.title, about: text.setup.password, submit: text.setup.next, action: '?/setup' },
		renew: { ...text.renewing, action: '?/codes' },
		off: { ...text.turningOff, action: '?/off' }
	};

	let dialog = $state<HTMLDialogElement>();
	let mode = $state<Mode>('setup');
	/** Secret and codes live only here, and only while the window is open. */
	let setup = $state<Setup | null>(null);
	let codes = $state<string[] | null>(null);
	let message = $state('');
	let sending = $state(false);
	const ask = $derived(asks[mode]);

	export function open(next: Mode) {
		clear();
		mode = next;
		dialog?.showModal();
	}
	function clear() {
		setup = null;
		codes = null;
		message = '';
	}

	const submit: FormSubmit = ({ formElement }) => {
		sending = true;
		message = '';
		// Without "update", the answer never becomes part of the page.
		return async ({ result }) => {
			sending = false;
			if (result.type !== 'success') {
				message = result.type === 'failure' ? String(result.data?.message) : account.failed;
				return;
			}
			formElement.reset();
			if (result.data?.setup) setup = result.data.setup as Setup;
			else {
				if (result.data?.codes) codes = result.data.codes as string[];
				else dialog?.close();
				await refreshAll();
			}
		};
	};
	const focus = (field: HTMLElement) => field.focus();
	/** The key is easier to type in groups. */
	const grouped = (secret: string) => secret.match(/.{1,4}/g)?.join(' ') ?? secret;
</script>

<dialog
	bind:this={dialog}
	onclose={clear}
	oncancel={(event) => {
		// The codes are never shown again, so Escape alone must not close them.
		if (codes) event.preventDefault();
	}}
	class="floating m-auto w-[calc(100%-2rem)] max-w-md p-6"
	aria-labelledby="factor-title"
>
	{#if codes}
		<h2 id="factor-title" class="text-xl font-semibold">{text.codes.title}</h2>
		{#if mode === 'setup'}<p class="mt-2 font-medium text-good">{text.codes.on}</p>{/if}
		<p class="mt-2 text-soft">{text.codes.about}</p>
		<CommandBox command={codes.join('\n')} label={text.codes.title} />
		<button type="button" class="btn btn-main mt-4 w-full" onclick={() => dialog?.close()}>{text.codes.saved}</button>
	{:else if setup}
		<h2 id="factor-title" class="text-xl font-semibold">{ask.title}</h2>
		<p class="mt-2">1. {text.setup.scan}</p>
		<!-- Always dark on white and with whole pixels, otherwise some phones cannot read it. -->
		<svg class="mx-auto mt-3 rounded-xl bg-white max-sm:w-36" width={(setup.qr.size + 8) * 5} viewBox="-4 -4 {setup.qr.size + 8} {setup.qr.size + 8}" role="img" aria-label={text.setup.qr} shape-rendering="crispEdges"><path d={setup.qr.path} fill="#000" /></svg>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- opens another app -->
		<a class="btn mt-3 w-full" href={setup.address}>{text.setup.here}</a>
		<details class="mt-1">
			<summary class="fold py-2.5 text-sm text-soft">{text.setup.byHand}</summary>
			<CommandBox command={grouped(setup.secret)} label={text.setup.key} wrap />
		</details>
		<form method="POST" action="?/confirm" class="mt-3" {@attach fromAction(enhance, () => submit)}>
			<input type="hidden" name="csrf" value={csrf} />
			<label class="grid gap-1.5"><span>2. {text.setup.enter}</span>
				<input class="field font-mono tracking-widest" name="code" autocomplete="one-time-code" inputmode="numeric" spellcheck="false" required maxlength="10" />
			</label>
			{@render buttons(text.setup.finish)}
		</form>
	{:else}
		<h2 id="factor-title" class="text-xl font-semibold">{ask.title}</h2>
		<p class="mt-2 text-soft">{ask.about}</p>
		<form method="POST" action={ask.action} class="mt-4 grid" {@attach fromAction(enhance, () => submit)}>
			<input type="hidden" name="csrf" value={csrf} />
			<input class="hidden" type="text" autocomplete="username" value={userName} readonly />
			<label class="grid gap-1.5"><span class="text-soft">{account.currentPassword}</span>
				<input class="field" type="password" name="current" autocomplete="current-password" required maxlength="200" {@attach focus} />
			</label>
			{#if mode !== 'setup'}
				<label class="mt-4 grid gap-1.5"><span class="text-soft">{text.code}</span>
					<input class="field font-mono tracking-widest" name="code" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required maxlength="40" />
				</label>
			{/if}
			{@render buttons(ask.submit)}
		</form>
	{/if}
</dialog>

{#snippet buttons(label: string)}
	<p class="mt-2 min-h-6 text-bad" role="alert">{message}</p>
	<div class="mt-2 grid grid-cols-2 gap-3">
		<button type="button" class="btn" onclick={() => dialog?.close()}>{general.cancel}</button>
		<button class="btn {mode === 'off' ? 'btn-bad' : 'btn-main'}" disabled={sending}>{label}</button>
	</div>
{/snippet}
