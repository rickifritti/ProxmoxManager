<script lang="ts">
	/** Light that falls from the chosen mark onto its details */
	let { color, left }: { color: string; left: string } = $props();
</script>

<span
	class="pointer-events-none absolute top-1/2 -bottom-7 w-10 -translate-x-1/2 transition-[left] duration-300 [clip-path:polygon(46%_0,54%_0,100%_100%,0_100%)]"
	style:left
	style:background="linear-gradient(color-mix(in oklab, {color}, transparent 60%), transparent)"
	aria-hidden="true"
></span>
