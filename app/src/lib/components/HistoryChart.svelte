<script lang="ts">
	import { dayMonth, locale, t } from '#lib/i18n/index.ts';
	import type { HistoryRange } from '#lib/types.ts';

	let {
		title,
		points,
		max,
		format,
		range,
		color
	}: {
		title: string;
		points: { time: number; value: number | null }[];
		/** Upper end of the axis */
		max: number;
		format: (value: number) => string;
		range: HistoryRange;
		/** Of what is measured, for example var(--load) */
		color: string;
	} = $props();
	const id = $props.id();

	const text = t().charts;
	const HEIGHT = 150;
	const PAD = 6;
	/** Room for the label above the highest line */
	const TOP = 20;
	let width = $state(320);
	let active = $state<number | null>(null);

	const first = $derived(points[0]?.time ?? 0);
	const last = $derived(points.at(-1)?.time ?? 1);
	const x = (time: number) => PAD + ((time - first) / Math.max(1, last - first)) * (width - 2 * PAD);
	const y = (value: number) => HEIGHT - (Math.min(value, max) / max) * (HEIGHT - TOP);

	/** Gaps stay gaps: the service was off or nothing was recorded. */
	const segments = $derived.by(() => {
		const result: { time: number; value: number }[][] = [];
		let open: { time: number; value: number }[] = [];
		for (const { time, value } of points) {
			if (value === null) {
				if (open.length) result.push(open);
				open = [];
			} else open.push({ time, value });
		}
		if (open.length) result.push(open);
		return result;
	});
	const line = (segment: { time: number; value: number }[]) =>
		segment.map((p, i) => `${i ? 'L' : 'M'}${x(p.time)},${y(p.value)}`).join('');
	const values = $derived(points.flatMap((p) => (p.value === null ? [] : [p.value])));
	const highest = $derived(values.length ? Math.max(...values) : null);
	const point = $derived(active === null ? null : (points[active] ?? null));
	const newest = $derived(points.findLast((p) => p.value !== null) ?? null);

	const timeLabel = (time: number) =>
		new Intl.DateTimeFormat(
			locale(),
			range === 'week'
				? { weekday: 'short', ...dayMonth(), hour: '2-digit', minute: '2-digit' }
				: range === 'day'
					? { weekday: 'short', hour: '2-digit', minute: '2-digit' }
					: { hour: '2-digit', minute: '2-digit' }
		).format(time * 1000);

	function move(event: PointerEvent & { currentTarget: SVGSVGElement }) {
		const position = event.clientX - event.currentTarget.getBoundingClientRect().left;
		const ratio = (position - PAD) / (width - 2 * PAD);
		active = Math.min(points.length - 1, Math.max(0, Math.round(ratio * (points.length - 1))));
	}
	function key(event: KeyboardEvent) {
		const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		if (!step) return;
		event.preventDefault();
		active = Math.min(points.length - 1, Math.max(0, (active ?? points.length) + step));
	}
</script>

<figure>
	<figcaption class="flex items-baseline justify-between gap-3">
		<span class="font-medium">{title}</span>
		<span class="text-sm text-soft tabular-nums" aria-live="polite">
			{#if point}
				<strong class="text-ink">{point.value === null ? text.noData : format(point.value)}</strong>
				· {timeLabel(point.time)}
			{:else if highest !== null}
				{text.highest(format(highest))}
			{/if}
		</span>
	</figcaption>
	{#if values.length === 0}
		<p class="mt-2 rounded-xl bg-sunken p-4 text-soft">{text.empty}</p>
	{:else}
		<div class="mt-1" bind:clientWidth={width} style:--glow={color}>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<svg
				{width}
				height={HEIGHT}
				class="block touch-pan-y overflow-visible"
				role="img"
				aria-label={text.about(title, format(highest ?? 0))}
				tabindex="0"
				onpointermove={move}
				onpointerdown={move}
				onpointerleave={() => (active = null)}
				onblur={() => (active = null)}
				onkeydown={key}
			>
				<defs>
					<linearGradient id="{id}-area" x1="0" x2="0" y1="0" y2="1">
						<stop offset="0" stop-color={color} stop-opacity="0.22" />
						<stop offset="1" stop-color={color} stop-opacity="0" />
					</linearGradient>
				</defs>
				{#each [0, 0.5, 1] as tick (tick)}
					<line x1="0" x2={width} y1={y(max * tick) - 0.5} y2={y(max * tick) - 0.5} class="stroke-line" />
				{/each}
				{#each segments as segment (segment[0]?.time)}
					<path d="{line(segment)}L{x(segment.at(-1)!.time)},{HEIGHT}L{x(segment[0]!.time)},{HEIGHT}Z" fill="url(#{id}-area)" />
					<path d={line(segment)} class="fill-none stroke-(--glow)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
				{/each}
				{#each [0.5, 1] as tick (tick)}
					<text x="0" y={y(max * tick) - 6} class="fill-soft stroke-card text-[0.6875rem] tabular-nums" stroke-width="4" paint-order="stroke" aria-hidden="true">{format(max * tick)}</text>
				{/each}
				{#if newest && !point}<circle cx={x(newest.time)} cy={y(newest.value ?? 0)} r="4" class="glow fill-(--glow) stroke-card" stroke-width="2" />{/if}
				{#if point}
					<line x1={x(point.time)} x2={x(point.time)} y1="0" y2={HEIGHT} class="stroke-soft" />
					{#if point.value !== null}
						<circle cx={x(point.time)} cy={y(point.value)} r="5" class="fill-(--glow) stroke-card" stroke-width="2" />
					{/if}
				{/if}
			</svg>
		</div>
		<div class="mt-1 flex justify-between text-sm text-soft tabular-nums">
			<span>{timeLabel(first)}</span><span>{timeLabel(last)}</span>
		</div>
		<details class="mt-1 text-sm text-soft">
			<summary class="fold py-1">{text.table}</summary>
			<div class="mt-1 max-h-60 overflow-y-auto rounded-lg border border-line">
				<table class="w-full text-left tabular-nums">
					<thead><tr><th class="px-3 py-1.5">{text.time}</th><th class="px-3 py-1.5">{title}</th></tr></thead>
					<tbody>
						{#each points as entry (entry.time)}
							<tr class="border-t border-line">
								<td class="px-3 py-1">{timeLabel(entry.time)}</td>
								<td class="px-3 py-1">{entry.value === null ? '–' : format(entry.value)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</details>
	{/if}
</figure>
