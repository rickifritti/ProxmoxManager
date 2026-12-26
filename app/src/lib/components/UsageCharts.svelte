<script lang="ts">
	import { formatBytes, formatPercent } from '#lib/format.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { HistoryPoint, HistoryRange } from '#lib/types.ts';
	import HistoryChart from './HistoryChart.svelte';

	let { history, maxMem, range }: { history: HistoryPoint[]; maxMem: number | null; range: HistoryRange } = $props();
	const text = t().charts;

	// Most services idle at a few percent. A fitting scale keeps their curve readable.
	const cpuScale = $derived.by(() => {
		const highest = Math.max(0, ...history.map((point) => point.cpu ?? 0));
		return [0.05, 0.1, 0.25, 0.5].find((step) => highest <= step) ?? 1;
	});
</script>

<HistoryChart title={text.cpu} points={history.map((p) => ({ time: p.time, value: p.cpu }))} max={cpuScale} format={formatPercent} {range} color="var(--load)" />
<HistoryChart title={text.ram} points={history.map((p) => ({ time: p.time, value: p.mem }))} max={maxMem || 1} format={formatBytes} {range} color="var(--load)" />
