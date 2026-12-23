<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Power from '@lucide/svelte/icons/power';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import type { Tone } from '#lib/types.ts';

	/** quiet: "good" is only a small dot, so that problems stand out in a long list. */
	let { tone, label, busy = false, quiet = false }: { tone: Tone; label: string; busy?: boolean; quiet?: boolean } = $props();

	// Only what needs attention gets a coloured background.
	const looks = {
		good: { icon: Check, css: 'text-good' },
		warn: { icon: Warn, css: 'rounded-full bg-warn-bg px-2.5 text-warn' },
		bad: { icon: X, css: 'rounded-full bg-bad-bg px-2.5 text-bad' },
		off: { icon: Power, css: 'text-soft' },
		unknown: { icon: Help, css: 'text-soft' }
	};
	const look = $derived(looks[tone]);
	const dot = $derived(quiet && tone === 'good' && !busy);
</script>

<span class="inline-flex items-center gap-1.5 py-1 text-sm font-medium {busy ? 'text-ink' : dot ? 'text-soft' : look.css}">
	{#if busy}
		<Loader size={16} class="animate-spin" aria-hidden="true" />
	{:else if dot}
		<span class="mr-0.5 size-2 rounded-full bg-good"></span>
	{:else}
		<look.icon size={16} aria-hidden="true" />
	{/if}
	{label}
</span>
