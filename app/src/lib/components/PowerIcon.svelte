<script lang="ts">
	import Octagon from '@lucide/svelte/icons/octagon-x';
	import Play from '@lucide/svelte/icons/play';
	import Power from '@lucide/svelte/icons/power';
	import Rotate from '@lucide/svelte/icons/rotate-cw';
	import type { PowerAction } from '#lib/types.ts';

	let { action, size = 18 }: { action: PowerAction; size?: number } = $props();
	const Icon = $derived({ start: Play, shutdown: Power, reboot: Rotate, stop: Octagon }[action]);
</script>

<Icon {size} aria-hidden="true" />
