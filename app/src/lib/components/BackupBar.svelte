<script lang="ts">
	/** null: no backup was found. A failed one is broken in two, so that it does not depend on the colour alone. */
	let { ok }: { ok: boolean | null } = $props();
</script>

{#if ok === null}
	<span class="block size-1 rounded-full bg-soft" aria-hidden="true"></span>
{:else if ok}
	<span class="glow block h-4 w-1.5 rounded-full bg-good" style:--glow="var(--good)" aria-hidden="true"></span>
{:else}
	<span class="glow flex h-5 flex-col justify-between" style:--glow="var(--bad)" aria-hidden="true">
		<span class="block h-2 w-1.5 rounded-full bg-bad"></span><span class="block h-2 w-1.5 rounded-full bg-bad"></span>
	</span>
{/if}
