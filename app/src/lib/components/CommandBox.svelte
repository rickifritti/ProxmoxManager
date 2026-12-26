<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';
	import { t } from '#lib/i18n/index.ts';

	let { command, label, wrap = false }: { command: string; label: string; wrap?: boolean } = $props();
	const text = t().updates.copy;
	let box = $state<HTMLElement>();
	let message = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		clearTimeout(timer);
		try {
			await navigator.clipboard.writeText(command);
			message = text.done;
			timer = setTimeout(() => (message = ''), 3_000);
		} catch {
			// Some browsers do not allow it. The text is then ready to be copied by hand.
			if (box) getSelection()?.selectAllChildren(box);
			message = text.byHand;
		}
	}
</script>

<div class="mt-2 overflow-hidden rounded-xl bg-sunken">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<pre class="overflow-x-auto p-3 text-[0.8125rem] leading-relaxed {wrap ? 'break-all whitespace-pre-wrap' : ''}" tabindex="0" role="region" aria-label={label}><code bind:this={box}>{command}</code></pre>
</div>
<div class="mt-2 flex items-center gap-3">
	<button type="button" class="btn" onclick={copy} aria-label={text.named(label)}>
		{#if message === text.done}<Check size={18} aria-hidden="true" />{:else}<Copy size={18} aria-hidden="true" />{/if}{text.button}
	</button>
	<span class="text-sm text-soft" role="status">{message}</span>
</div>
