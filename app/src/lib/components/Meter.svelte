<script lang="ts">
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import { t } from '#lib/i18n/index.ts';
	import { formatPercent } from '#lib/format.ts';
	import LightLine from './LightLine.svelte';

	let {
		label,
		value,
		detail = '',
		warnAt = 2,
		badAt = 2
	}: {
		label: string;
		/** 0..1, null if unknown */
		value: number | null;
		detail?: string;
		warnAt?: number;
		badAt?: number;
	} = $props();

	const level = $derived(
		value === null || value < warnAt ? 'normal' : value < badAt ? 'warn' : 'bad'
	);
	const color = $derived({ normal: 'var(--good)', warn: 'var(--warn-fill)', bad: 'var(--bad)' }[level]);
	const width = $derived(Math.min(100, Math.max(0, (value ?? 0) * 100)));
</script>

<div>
	<div class="flex min-h-7 items-center justify-between gap-3">
		<span class="text-soft">{label}</span>
		<span class="flex items-center gap-1.5 font-medium">
			{#if level !== 'normal'}
				<Warn size={16} class={level === 'bad' ? 'text-bad' : 'text-warn'} aria-label={t().storage.almostFull} />
			{/if}
			{formatPercent(value)}
		</span>
	</div>
	{#if value !== null}
		<div
			class="mt-1"
			role="meter"
			aria-label={label}
			aria-valuemin="0"
			aria-valuemax="100"
			aria-valuenow={Math.round(width)}
		>
			<LightLine {value} {color} />
		</div>
	{/if}
	{#if detail}<p class="mt-1 text-sm text-soft">{detail}</p>{/if}
</div>
