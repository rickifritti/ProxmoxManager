<script lang="ts">
	import type { Snippet } from 'svelte';

	/** The ring that every page of the app has, around what is given */
	let { color, children }: { color: string; children: Snippet } = $props();
	const PARTS = 12;
	const step = 100 / PARTS;
</script>

<span class="relative grid size-24 place-items-center" style:--glow={color}>
	<svg viewBox="0 0 100 100" class="absolute inset-0 size-full -rotate-90 overflow-visible" fill="none" aria-hidden="true">
		{#each { length: PARTS }, index (index)}
			<circle class="glow part-in stroke-(--glow)" style:--i={index * 2} cx="50" cy="50" r="42" pathLength="100" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="{step - 4} {100 - step + 4}" stroke-dashoffset={-index * step} />
		{/each}
	</svg>
	{@render children()}
</span>
