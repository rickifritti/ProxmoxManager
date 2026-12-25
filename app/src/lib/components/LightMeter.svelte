<script lang="ts">
	import { formatPercent } from '#lib/format.ts';
	import LightLine from './LightLine.svelte';

	let { label, value, warnAt = 2, badAt = 2 }: { label: string; /** 0..1, null if unknown */ value: number | null; warnAt?: number; badAt?: number } = $props();

	const color = $derived(value === null || value < warnAt ? 'var(--good)' : value < badAt ? 'var(--warn-fill)' : 'var(--bad)');
</script>

<span class="flex items-center gap-3 text-sm">
	<span class="w-8 shrink-0 text-soft">{label}</span>
	<span class="flex-1"><LightLine {value} {color} /></span>
	<span class="w-11 shrink-0 text-right font-medium tabular-nums">{formatPercent(value)}</span>
</span>
