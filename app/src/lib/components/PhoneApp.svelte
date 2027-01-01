<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { formatDay } from '#lib/format.ts';
	import { keepValues, type FormSubmit } from '#lib/forms.ts';
	import { t } from '#lib/i18n/index.ts';

	/** The app for the iPhone is still being developed. That is why this is folded away next to the betas. */
	interface Info {
		phones: { id: number; name: string; addedAt: number }[];
		keyId: string | null;
		/** Messages go through the relay. Then only an app that somebody has built themselves needs a key. */
		relay: boolean;
		possible: boolean;
	}
	let { info, csrf, error }: { info: Info; csrf: string; error: string | null } = $props();
	const text = t().notify.phone;
	const forKey = $derived(info.relay ? text.ownKey : text.key);

	const removeKey: FormSubmit = ({ cancel }) => {
		if (!confirm(forKey.confirmRemove)) cancel();
	};
</script>

<details class="px-5 sm:px-6">
	<summary class="fold py-4 font-medium">{text.title}</summary>
	<div class="pb-5">
		<p class="text-soft">{text.about} {#if info.relay && info.keyId === null}{text.relay}{/if}</p>
		{#if info.possible}
			{#if info.phones.length === 0}
				<p class="mt-3">{text.empty}</p>
			{:else}
				<ul class="mt-2 divide-y divide-line">
					{#each info.phones as phone (phone.id)}
						<li class="flex min-h-14 items-center justify-between gap-4 py-2">
							<span><span class="block font-medium">{phone.name}</span><span class="block text-sm text-soft">{text.since(formatDay(phone.addedAt))}</span></span>
							<form method="POST" action="?/forget" {@attach fromAction(enhance, () => keepValues)}>
								<input type="hidden" name="csrf" value={csrf} />
								<input type="hidden" name="id" value={phone.id} />
								<button class="btn" aria-label="{text.remove}: {phone.name}">{text.remove}</button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
		{#if info.keyId !== null}
			<form method="POST" action="?/noKey" class="mt-3 flex flex-wrap items-center justify-between gap-3" {@attach fromAction(enhance, () => removeKey)}>
				<input type="hidden" name="csrf" value={csrf} />
				<p class="text-sm text-soft">{text.key.saved(info.keyId)}</p>
				<button class="btn">{text.key.remove} …</button>
			</form>
		{:else}
			<h3 class="mt-5 font-medium">{forKey.title}</h3>
			<p class="mt-1 text-sm text-soft">{forKey.about}</p>
			<form method="POST" action="?/key" class="mt-3 grid gap-3" {@attach fromAction(enhance, () => keepValues)}>
				<input type="hidden" name="csrf" value={csrf} />
				<label class="grid gap-1.5"><span class="text-soft">{text.key.file}</span>
					<textarea class="field font-mono text-sm" name="key" rows="5" autocomplete="off" spellcheck="false" required placeholder="-----BEGIN PRIVATE KEY-----"></textarea>
				</label>
				<div class="grid gap-3 sm:grid-cols-2">
					<label class="grid gap-1.5"><span class="text-soft">{text.key.keyId}</span><input class="field" name="keyId" autocomplete="off" spellcheck="false" required maxlength="10" /></label>
					<label class="grid gap-1.5"><span class="text-soft">{text.key.teamId}</span><input class="field" name="teamId" autocomplete="off" spellcheck="false" required maxlength="10" /></label>
				</div>
				<div class="flex flex-wrap items-center gap-3">
					<button class="btn">{text.key.save}</button>
					{#if error}<p role="status" class="text-bad">{error}</p>{/if}
				</div>
			</form>
		{/if}
	</div>
</details>
