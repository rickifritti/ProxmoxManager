<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import type { Tone } from '#lib/types.ts';

	/** One part of the ring per service. The label says what the green ones are. */
	let { tones, label, count }: { tones: Tone[]; label: (good: number, all: number) => string; /** Shown in the middle instead of how many are green */ count?: number } = $props();

	const colors: Record<Tone, string> = { good: 'var(--good)', warn: 'var(--warn-fill)', bad: 'var(--bad)', unknown: 'var(--ink-soft)', off: 'var(--line)' };
	const RADIUS = 40;
	const good = $derived(tones.filter((tone) => tone === 'good').length);
	const step = $derived(100 / tones.length);
	// The ends are round, so the gap has to be wider than it looks. With many services the parts get shorter, not the gap.
	const part = $derived(tones.length === 1 ? 100 : Math.max(step - 3.4, 0.1));
</script>

<span class="relative grid size-24 shrink-0 place-items-center sm:size-28" role="img" aria-label={label(good, tones.length)}>
	<svg viewBox="0 0 100 100" class="absolute inset-0 size-full -rotate-90 overflow-visible">
		{#each tones as tone, index (index)}
			<circle
				class="glow part-in"
				style:--i={index}
				cx="50"
				cy="50"
				r={RADIUS}
				fill="none"
				pathLength="100"
				stroke-width="5"
				stroke-linecap="round"
				stroke-dasharray="{part} {100 - part}"
				stroke-dashoffset={-index * step}
				style:stroke={colors[tone]}
				style:--glow={colors[tone]}
			/>
		{/each}
	</svg>
	<span class="text-center leading-none">
		<span class="block text-3xl font-semibold tracking-tight tabular-nums">{count ?? good}</span>
		<span class="mt-1 block text-xs text-soft">{t().overview.ring.of(tones.length)}</span>
	</span>
</span>
