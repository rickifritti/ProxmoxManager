<script lang="ts">
	import { ranges } from '#lib/ranges.ts';
	import type { HistoryRange } from '#lib/types.ts';

	let { range }: { range: HistoryRange } = $props();
</script>

<div class="flex gap-1 rounded-xl bg-sunken p-1" role="group" aria-label="Zeitraum">
	{#each ranges as entry (entry.id)}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, only the query changes -->
		<a href="?zeitraum={entry.slug}" data-sveltekit-reset="off" aria-current={range === entry.id ? 'true' : undefined} class="grid min-h-9 place-items-center rounded-lg px-3 text-sm font-medium {range === entry.id ? 'bg-card' : 'text-soft'}">{entry.label}</a>
	{/each}
</div>
