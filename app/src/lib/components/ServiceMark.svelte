<script lang="ts">
	import sprite from '#lib/assets/logos.svg';
	import { isIconName } from '#lib/icon-names.ts';
	import { iconHues, logoColors, type LogoName } from '#lib/service-marks.ts';
	import ServiceIcon from './ServiceIcon.svelte';

	/** The logo of a known app, or the icon that was chosen, in its own colour. The surrounding colour wins when the service is down. */
	let { icon, logo = null, size = 22, down = false }: { icon: string; logo?: LogoName | null; size?: number; down?: boolean } = $props();

	const hue = $derived(isIconName(icon) ? iconHues[icon] : null);
	const own = $derived(logo ? logoColors[logo] : hue === null ? 'var(--ink-soft)' : `oklch(0.72 0.11 ${hue})`);
</script>

<span class={down ? 'inline-flex' : 'mark'} style:--own={own}>
	{#if logo}
		<svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><use href="{sprite}#{logo}" /></svg>
	{:else}
		<ServiceIcon name={icon} {size} />
	{/if}
</span>
