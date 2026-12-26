<script lang="ts">
	import { formatRate } from '#lib/format.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { HistoryPoint, HistoryRange } from '#lib/types.ts';
	import HistoryChart from './HistoryChart.svelte';

	let { history, range }: { history: HistoryPoint[]; range: HistoryRange } = $props();
	const text = t().charts;

	/** Both charts share one scale, so that they can be compared. */
	const scale = $derived.by(() => {
		const highest = Math.max(1024, ...history.map((p) => Math.max(p.netIn ?? 0, p.netOut ?? 0)));
		const unit = 1024 ** Math.floor(Math.log(highest) / Math.log(1024));
		const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1024].find((n) => highest <= n * unit) ?? 1024;
		return step * unit;
	});
</script>

<HistoryChart title={text.received} points={history.map((p) => ({ time: p.time, value: p.netIn }))} max={scale} format={formatRate} {range} color="var(--net)" />
<HistoryChart title={text.sent} points={history.map((p) => ({ time: p.time, value: p.netOut }))} max={scale} format={formatRate} {range} color="var(--net)" />
