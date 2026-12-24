<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { outcomeColor } from '#lib/timeline.ts';
	import type { RunOutcome } from '#lib/types.ts';

	let { outcome, selected = false, pulse = false }: { outcome: RunOutcome; selected?: boolean; pulse?: boolean } = $props();

	/** Each has a shape of its own, so that they do not depend on the colour alone. */
	const looks: Record<RunOutcome, string> = {
		ok: 'size-3 border-[2.5px] bg-card',
		partly: 'size-3.5 bg-(--glow)',
		failed: 'size-4 bg-(--glow)',
		missed: 'size-3.5 border-2 border-dotted bg-card',
		nothing: 'size-2 bg-(--glow)'
	};
</script>

<span class="grid place-items-center" style:--glow={outcomeColor[outcome]} aria-hidden="true">
	{#if pulse}<span class="col-start-1 row-start-1 size-4 animate-ping rounded-full bg-(--glow) opacity-20 [animation-duration:2.5s]"></span>{/if}
	<span class="glow col-start-1 row-start-1 grid place-items-center rounded-full border-(--glow) transition-all duration-200 group-hover:scale-125 {selected ? 'size-5.5 border-[3px] bg-card' : looks[outcome]}">
		{#if selected}<span class="size-2 rounded-full bg-(--glow)"></span>
		{:else if outcome === 'failed'}<X size={11} strokeWidth={4} class="text-card" />{/if}
	</span>
</span>
