<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import { formatPercent } from '#lib/format.ts';

	/** One closed ring that fills up. ServiceRing is the one with a part per service. */
	let { value, color, caption }: { /** 0..1 */ value: number; color: string; caption: string } = $props();

	const filled = $derived(Math.min(100, Math.max(0, value * 100)));
</script>

<span class="relative grid size-24 shrink-0 place-items-center sm:size-28" role="img" aria-label={t().storage.usedShare(caption, formatPercent(value))} style:--glow={color}>
	<svg viewBox="0 0 100 100" class="absolute inset-0 size-full -rotate-90 overflow-visible" fill="none" stroke-width="5">
		<circle cx="50" cy="50" r="40" class="stroke-line" />
		<circle cx="50" cy="50" r="40" class="ring-in glow stroke-(--glow) transition-[stroke-dasharray] duration-700" pathLength="100" stroke-linecap="round" stroke-dasharray="{filled} 100" />
	</svg>
	<span class="max-w-16 text-center leading-none">
		<span class="block text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums">{formatPercent(value)}</span>
		<span class="mt-1 block truncate text-xs text-soft">{caption}</span>
	</span>
</span>
