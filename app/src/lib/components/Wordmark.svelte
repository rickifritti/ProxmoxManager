<script lang="ts">
	/** The name of the project as in the iPhone app. The x is made of two arrows, the orange one points back. */
	let { label }: { label: string } = $props();
	const id = $props.id();
	// On a field of 711 by 222: small letters are 100 high, lines 21 wide. x is where the light of a letter starts.
	const letters: { x: number; lines: string[] }[] = [
		{ x: 10.5, lines: ['M10.5 70.5V130.5A40 40 0 0 0 90.5 130.5V70.5M90.5 125.5V170.5'] },
		{ x: 136.5, lines: ['M136.5 170.5V70.5', 'M136.5 110.5A40 40 0 0 1 216.5 110.5V170.5'] },
		{ x: 258.5, lines: ['M306.5 70.5A48 50 0 1 0 306.5 170.5A48 50 0 1 0 306.5 70.5', 'M354.5 170.5V10.5'] },
		{ x: 402.5, lines: ['M402.5 170.5V70.5', 'M402.5 113.5A42 42 0 0 1 446 71.5'] },
		{ x: 478.5, lines: ['M478.5 70.5L522.5 170.5', 'M566.5 70.5L504.5 211.5'] },
		{ x: 600.5, lines: ['M600.5 70.5L635.5 120.5L600.5 170.5'] }
	];
</script>

<svg viewBox="0 0 711 222" role="img" aria-label={label} fill="none" stroke-width="21" stroke-linecap="round" stroke-linejoin="round" class="word">
	<defs>
		<!-- Every letter shines on its own, or the last ones would be darker than the first. -->
		{#each letters as { x }, index (x)}
			<linearGradient id="{id}-{index}" gradientUnits="userSpaceOnUse" x1={x} y1="11" x2={x + 40} y2="215">
				<stop offset=".25" stop-color="var(--metal-1)" /><stop offset=".48" stop-color="var(--metal-2)" /><stop offset=".62" stop-color="var(--metal-3)" />
				<stop offset=".74" stop-color="var(--metal-4)" /><stop offset="1" stop-color="var(--metal-5)" />
			</linearGradient>
		{/each}
	</defs>
	{#each letters as { x, lines }, index (x)}
		{#each lines as line (line)}<path class="letter" style:--i={index} d={line} pathLength="1" stroke="url(#{id}-{index})" />{/each}
	{/each}
	<path class="back" d="M700.5 70.5L665.5 120.5L700.5 170.5" />
</svg>

<style>
	.word {
		--metal-1: light-dark(#4a4d53, #fff);
		--metal-2: light-dark(#2e3035, #e9ebed);
		--metal-3: light-dark(#0f1012, #b4b9c0);
		--metal-4: light-dark(#33363b, #dde0e3);
		--metal-5: light-dark(#17181b, #a9aeb6);
		overflow: visible;
	}
	.back {
		stroke: light-dark(#e57000, var(--accent));
	}
	@media (prefers-reduced-motion: no-preference) {
		.letter {
			stroke-dasharray: 1 1.2;
			animation: write 520ms calc(var(--i) * 70ms) cubic-bezier(0.3, 0.6, 0.2, 1) backwards;
		}
		/* Comes from the right, as the last part */
		.back {
			animation: back 480ms 620ms cubic-bezier(0.2, 0.8, 0.2, 1.1) backwards;
		}
	}
	@keyframes write {
		from {
			opacity: 0;
			stroke-dashoffset: 1;
		}
	}
	@keyframes back {
		from {
			opacity: 0;
			translate: 70px;
		}
	}
</style>
