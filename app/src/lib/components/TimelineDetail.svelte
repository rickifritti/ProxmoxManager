<script lang="ts">
	import type { Snippet } from 'svelte';

	/** The box below a time axis, in the colour of the chosen mark */
	let { color, children }: { color: string; children: Snippet } = $props();
</script>

<div class="relative mt-3 rounded-xl border px-4 py-3" aria-live="polite" style:border-color="color-mix(in oklab, var(--line), {color} 45%)" style:background="color-mix(in oklab, var(--card), {color} 6%)">
	{@render children()}
</div>
