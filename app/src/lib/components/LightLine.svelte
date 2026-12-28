<script lang="ts">
	/** A line of light up to the value, like the lines on the time axes */
	let { value, color }: { /** 0..1 */ value: number | null; color: string } = $props();

	const width = $derived(Math.min(100, Math.max(0, (value ?? 0) * 100)));
</script>

<span class="relative block h-3" style:--glow={color} aria-hidden="true">
	<span class="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-line"></span>
	{#if value !== null}
		<span class="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full bg-linear-to-r from-transparent to-(--glow) transition-[width] duration-700" style:width="{width}%"></span>
		<!-- Needs its own layer (will-change): Safari otherwise leaves the ring behind when it moves. -->
		<span class="glow absolute top-1/2 size-2.5 -translate-1/2 rounded-full border-2 border-(--glow) bg-card transition-[left] will-change-transform duration-700" style:left="clamp(5px, {width}%, 100% - 5px)"></span>
	{/if}
</span>
