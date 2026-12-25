<script lang="ts">
	import { formatPercent } from '#lib/format.ts';

	/** A line of light up to the value, like the lines on the time axes */
	let { label, value, warnAt = 2, badAt = 2 }: { label: string; /** 0..1, null if unknown */ value: number | null; warnAt?: number; badAt?: number } = $props();

	const color = $derived(value === null || value < warnAt ? 'var(--good)' : value < badAt ? 'var(--warn-fill)' : 'var(--bad)');
	const width = $derived(Math.min(100, Math.max(0, (value ?? 0) * 100)));
</script>

<span class="flex items-center gap-3 text-sm" style:--glow={color}>
	<span class="w-8 shrink-0 text-soft">{label}</span>
	<span class="relative h-3 flex-1" aria-hidden="true">
		<span class="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-line"></span>
		{#if value !== null}
			<span class="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-linear-to-r from-transparent to-(--glow) transition-[width] duration-700" style:width="{width}%"></span>
			<span class="glow absolute top-1/2 size-2.5 -translate-1/2 rounded-full border-2 border-(--glow) bg-card transition-[left] duration-700" style:left="clamp(5px, {width}%, 100% - 5px)"></span>
		{/if}
	</span>
	<span class="w-11 shrink-0 text-right font-medium tabular-nums">{formatPercent(value)}</span>
</span>
