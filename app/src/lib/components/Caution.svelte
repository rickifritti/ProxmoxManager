<script lang="ts">
	import Warn from '@lucide/svelte/icons/triangle-alert';

	/** What to know before the update of an app */
	let { text }: { text: string } = $props();
</script>

<span class="mt-0.5 flex gap-1.5 text-sm wrap-anywhere"><Warn size={15} class="mt-0.5 shrink-0 text-warn" aria-hidden="true" /><span class="min-w-0">{text}</span></span>
