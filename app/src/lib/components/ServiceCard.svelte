<script lang="ts">
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import Star from '@lucide/svelte/icons/star';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import type { FormSubmit } from '#lib/forms.ts';
	import { formatPercent, share } from '#lib/format.ts';
	import type { Service } from '#lib/types.ts';
	import PowerIcon from './PowerIcon.svelte';
	import ServiceMark from './ServiceMark.svelte';
	import ServiceState from './ServiceState.svelte';

	let { service, tech, csrf }: { service: Service; tech: boolean; csrf: string } = $props();
	const control = getControl();
	const { card, power } = t().services;
	const actions = $derived(control.pending[service.vmid] ? [] : service.actions);
	const down = $derived(service.tone === 'bad');

	let open = $state(false);
	let menu = $state<HTMLElement>();
	let toggle = $state<HTMLButtonElement>();

	function closeOutside(event: Event) {
		if (!open || !(event.target instanceof Node)) return;
		if (!menu?.contains(event.target) && !toggle?.contains(event.target)) open = false;
	}
	/** Closing earlier would remove the form before it is sent. */
	const submitFavorite: FormSubmit = () => {
		open = false;
		return ({ update }) => update();
	};
	function keys(event: KeyboardEvent) {
		if (!open) return;
		if (event.key === 'Escape') {
			open = false;
			toggle?.focus();
		}
	}
</script>

<svelte:window onpointerdown={closeOutside} onfocusin={closeOutside} onkeydown={keys} />

<article class="card relative flex flex-col p-4 transition-colors hover:border-soft/50 {open ? 'z-10' : ''}">
	<!-- Fills the card, so everything stays in the middle when a neighbor in the row is taller -->
	<div class="flex flex-1 items-center gap-3">
		<div class="mark-tile size-12 {down ? 'down' : ''}"><ServiceMark icon={service.icon} logo={service.logo} size={24} {down} /></div>
		<div class="min-w-0 flex-1">
			<h3 class="truncate font-semibold">
				<!-- The link covers the whole card. The buttons lie above it. -->
				<a
					class="after:absolute after:inset-0 after:rounded-[1.25rem]"
					href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(service.vmid) })}>{service.title}</a
				>
			</h3>
			<div class="flex flex-wrap items-center gap-x-3">
				<ServiceState {service} quiet />
				{#if service.update?.state === 'available' && !service.updating}
					<span class="inline-flex items-center gap-1 text-sm text-soft"><Update size={15} aria-hidden="true" />{card.update}</span>
				{/if}
			</div>
		</div>
		<div class="relative -mr-1.5 flex">
			{#if service.link}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- external address -->
				<a class="icon-btn" href={service.link} target="_blank" rel="noopener noreferrer" aria-label={card.openNamed(service.title)} title={card.openLink}>
					<ExternalLink size={19} aria-hidden="true" />
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
			<button bind:this={toggle} class="icon-btn" aria-expanded={open} aria-label={card.actions(service.title)} onclick={() => (open = !open)}>
				<Ellipsis size={20} aria-hidden="true" />
			</button>
			{#if open}
				<div bind:this={menu} class="floating absolute top-12 right-0 w-60 p-1.5" role="group" aria-label={card.actions(service.title)}>
					{#each actions as action (action)}
						<button
							class="menu-item {action === 'stop' ? 'text-bad' : ''}"
							onclick={() => {
								open = false;
								control.run(service, action);
							}}><PowerIcon {action} />{power[action].label}{action === 'stop' ? ' …' : ''}</button
						>
					{/each}
					{#if service.isOwn}
						<p class="px-3 py-2 text-sm text-soft">{card.own}</p>
					{/if}
					<form method="POST" action="/?/favorite" {@attach fromAction(enhance, () => submitFavorite)}>
						<input type="hidden" name="csrf" value={csrf} />
						<input type="hidden" name="vmid" value={service.vmid} />
						<input type="hidden" name="favorite" value={service.favorite ? '0' : '1'} />
						<button class="menu-item">
							<Star size={18} fill={service.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
							{service.favorite ? card.removeFavorite : card.addFavorite}
						</button>
					</form>
				</div>
			{/if}
		</div>
	</div>

	{#if tech}
		<dl class="mt-3 grid grid-cols-4 gap-2 border-t border-line pt-3 text-sm">
			{#each [[card.cpu, service.cpu], [card.ram, share(service.mem, service.maxMem)], [card.disk, share(service.disk, service.maxDisk)]] as const as [label, value] (label)}
				<div>
					<dt class="text-soft">{label}</dt>
					<dd class="font-medium tabular-nums">{value === null ? '–' : formatPercent(value)}</dd>
				</div>
			{/each}
			<div class="min-w-0">
				<dt class="text-soft">{service.vmid}</dt>
				<dd class="truncate font-medium">{service.node}</dd>
			</div>
		</dl>
	{/if}
</article>
