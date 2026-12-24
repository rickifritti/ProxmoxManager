<script lang="ts">
	import type { RunOutcome } from '#lib/types.ts';

	let { outcome, selected = false }: { outcome: RunOutcome; selected?: boolean } = $props();

	/** Dots like the ones of the services. Problems have a halo, so that they do not depend on the colour alone. */
	const looks: Record<RunOutcome, string> = {
		ok: 'size-2.5 bg-good',
		partly: 'size-2.5 bg-warn-fill ring-3 ring-warn-bg',
		failed: 'size-2.5 bg-bad ring-3 ring-bad-bg',
		nothing: 'size-1.5 bg-soft',
		missed: 'size-2.5 border-2 border-warn-fill bg-card'
	};
</script>

<span class="block shrink-0 rounded-full {looks[outcome]} {selected ? 'outline-2 outline-offset-3 outline-ink' : ''}" aria-hidden="true"></span>
