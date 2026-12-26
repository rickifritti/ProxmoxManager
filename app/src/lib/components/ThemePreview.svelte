<script lang="ts">
	import type { Theme } from '#lib/theme.ts';

	/** The app in small, in the colours of the theme. "auto" is half light, half dark. */
	let { theme }: { theme: Theme } = $props();
</script>

{#snippet look(name: string, css: string)}
	<span class="block bg-page {css}" data-theme={name}>
		<span class="absolute inset-x-[9%] top-[14%] flex items-center justify-between">
			<span class="h-1 w-1/3 rounded-full bg-ink"></span>
			<span class="size-1.5 rounded-full bg-accent"></span>
		</span>
		<span class="absolute inset-x-[9%] top-[32%] bottom-[14%] flex items-center gap-[8%] rounded-md border border-line bg-card px-[8%]">
			<span class="aspect-square h-[58%] rounded-full border-2 border-good"></span>
			<span class="grid flex-1 gap-1">
				<span class="h-1 w-full rounded-full bg-ink"></span>
				<span class="h-2 w-3/5 rounded-sm bg-accent"></span>
			</span>
		</span>
	</span>
{/snippet}

<span class="relative block aspect-[8/5] overflow-hidden rounded-xl border border-line" aria-hidden="true">
	{#if theme === 'auto'}
		{@render look('light', 'absolute inset-0')}
		{@render look('dark', 'absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]')}
	{:else}
		{@render look(theme, 'absolute inset-0')}
	{/if}
</span>
