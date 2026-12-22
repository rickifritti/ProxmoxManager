<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Power from '@lucide/svelte/icons/power';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import type { Tone } from '#lib/types.ts';

	let { tone, label }: { tone: Tone; label: string } = $props();

	const looks = {
		good: { icon: Check, css: 'bg-good-bg text-good' },
		warn: { icon: Warn, css: 'bg-warn-bg text-warn' },
		bad: { icon: X, css: 'bg-bad-bg text-bad' },
		off: { icon: Power, css: 'bg-sunken text-soft' },
		unknown: { icon: Help, css: 'bg-sunken text-soft' }
	};
	const look = $derived(looks[tone]);
</script>

<span
	class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium {look.css}"
>
	<look.icon size={16} aria-hidden="true" />
	{label}
</span>
