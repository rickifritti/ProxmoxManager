<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import X from '@lucide/svelte/icons/x';
	import type { RunOutcome } from '#lib/types.ts';

	let { outcome, selected = false }: { outcome: RunOutcome; selected?: boolean } = $props();

	/** Each has its own shape too, so that it does not depend on the colour. */
	const looks: Record<RunOutcome, string> = {
		ok: 'size-[18px] rounded-full bg-good text-card',
		partly: 'size-[18px] rounded-full bg-warn-fill text-[#1f1500]',
		failed: 'size-[18px] rounded-[5px] bg-bad text-card',
		nothing: 'size-2.5 rounded-full bg-soft',
		missed: 'size-[18px] rounded-full border-2 border-dashed border-warn bg-card'
	};
</script>

<span class="grid shrink-0 place-items-center transition-transform {looks[outcome]} {selected ? 'outline-2 sm:scale-125 outline-offset-2 outline-ink' : ''}" aria-hidden="true">
	{#if outcome === 'ok'}<Check size={12} strokeWidth={3.5} />
	{:else if outcome === 'failed'}<X size={12} strokeWidth={3.5} />
	{:else if outcome === 'partly'}<span class="text-xs leading-none font-bold">!</span>{/if}
</span>
