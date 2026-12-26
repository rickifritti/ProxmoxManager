<script lang="ts">
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import { t } from '#lib/i18n/index.ts';
	import { formatPercent } from '#lib/format.ts';

	/** One value of a service or host as a small ring. ShareRing is the big one that stands for a whole page. */
	let {
		label,
		value,
		detail = '',
		warnAt = 2,
		badAt = 2
	}: { label: string; /** 0..1, null if unknown */ value: number | null; detail?: string; warnAt?: number; badAt?: number } = $props();

	const filled = $derived(Math.min(100, Math.max(0, (value ?? 0) * 100)));
	const color = $derived(value === null || value < warnAt ? 'var(--good)' : value < badAt ? 'var(--warn-fill)' : 'var(--bad)');
</script>

<div class="flex min-w-0 flex-col items-center gap-2 text-center sm:flex-row sm:gap-4 sm:text-left" style:--glow={color}>
	<span class="relative grid size-20 shrink-0 place-items-center" role={value === null ? undefined : 'meter'} aria-label={label} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(filled)}>
		<svg viewBox="0 0 80 80" class="absolute inset-0 size-full -rotate-90 overflow-visible" fill="none" stroke-width="4.5" aria-hidden="true">
			<circle cx="40" cy="40" r="35" class="stroke-line" />
			{#if value !== null}<circle cx="40" cy="40" r="35" class="ring-in glow stroke-(--glow) transition-[stroke-dasharray] duration-700" pathLength="100" stroke-linecap="round" stroke-dasharray="{filled} 100" />{/if}
		</svg>
		<span class="text-lg font-semibold tracking-tight whitespace-nowrap">{value === null ? '–' : formatPercent(value)}</span>
	</span>
	<span class="min-w-0">
		<span class="flex items-center justify-center gap-1.5 font-medium sm:justify-start">
			{label}
			{#if value !== null && value >= warnAt}<Warn size={16} class="shrink-0 {value >= badAt ? 'text-bad' : 'text-warn'}" aria-label={t().storage.almostFull} />{/if}
		</span>
		{#if detail}<span class="block text-xs tracking-tight text-soft sm:text-sm sm:tracking-normal">{detail}</span>{/if}
	</span>
</div>
