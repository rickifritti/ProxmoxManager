<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Close from '@lucide/svelte/icons/x';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/circle-x';
	import { t } from '#lib/i18n/index.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import type { Operation, Service } from '#lib/types.ts';

	let { operations, services }: { operations: Operation[]; services: Service[] } = $props();
	const control = getControl();
	const { general, services: names } = t();
	const { notices, power } = names;

	/** Good news leaves by itself, problems stay until they are closed. */
	let seen = $state<string[]>([]);
	const visible = $derived(operations.filter((op) => !seen.includes(op.id)));
	const finished = $derived(visible.filter((op) => op.state === 'done').map((op) => op.id).join());
	$effect(() => {
		if (!finished) return;
		const ids = finished.split(',');
		const timer = setTimeout(() => (seen = [...seen, ...ids]), 5000);
		return () => clearTimeout(timer);
	});
	$effect(() => {
		if (!control.quieted) return;
		const timer = setTimeout(() => (control.quieted = null), 12_000);
		return () => clearTimeout(timer);
	});
	const quietText = $derived.by(() => {
		if (!control.quieted) return null;
		const { kind, services } = control.quieted;
		const name = services.length === 1 ? services[0]!.title : general.services(services.length);
		return kind === 'mayBeOff'
			? { name, ...notices.mayBeOff }
			: { name, title: notices.noBackup.title(services.length), text: notices.noBackup.text };
	});
	const serviceOf = (op: Operation) =>
		services.find((s) => s.vmid === op.vmid) ?? { vmid: op.vmid, title: notices.service(op.vmid) };
</script>

<div
	class="print:hidden pointer-events-none fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 grid justify-items-end gap-2 sm:right-6 lg:bottom-6 sm:left-auto sm:w-96"
	aria-live="polite"
>
	{#if control.error}
		<div class="floating pointer-events-auto flex w-full items-start gap-3 p-4">
			<X size={20} class="mt-0.5 shrink-0 text-bad" aria-hidden="true" />
			<p class="flex-1">{control.error}</p>
			<button class="icon-btn -m-2.5" aria-label={notices.close} onclick={() => (control.error = null)}><Close size={18} /></button>
		</div>
	{/if}
	{#if quietText}
		<div class="floating pointer-events-auto flex w-full items-start gap-3 p-4">
			<Check size={20} class="mt-0.5 shrink-0 text-good" aria-hidden="true" />
			<div class="min-w-0 flex-1">
				<p class="wrap-anywhere"><strong class="font-semibold">{quietText.name}</strong> {quietText.title}</p>
				<p class="mt-0.5 text-sm text-soft">{quietText.text} {notices.change}</p>
				<button class="btn mt-3" onclick={() => control.undoQuiet()}>{notices.undo}</button>
			</div>
			<button class="icon-btn -m-2.5" aria-label={notices.close} onclick={() => (control.quieted = null)}><Close size={18} /></button>
		</div>
	{/if}
	{#each visible as op (op.id)}
		{const service = $derived(serviceOf(op))}
		<div class="floating pointer-events-auto w-full p-4">
			<div class="flex items-start gap-3">
				{#if op.state === 'running'}
					<Loader size={20} class="mt-0.5 shrink-0 animate-spin text-soft" aria-hidden="true" />
					<p class="flex-1"><strong class="font-semibold">{service.title}</strong><br /><span class="text-soft">{power[op.action].busy} …</span></p>
				{:else if op.state === 'done'}
					<Check size={20} class="mt-0.5 shrink-0 text-good" aria-hidden="true" />
					<p class="flex-1"><strong class="font-semibold">{service.title}</strong> {power[op.action].done}</p>
				{:else if op.problem}
					<X size={20} class="mt-0.5 shrink-0 text-bad" aria-hidden="true" />
					<div class="min-w-0 flex-1">
						<p class="text-sm text-soft">{service.title}</p>
						<p class="font-semibold">{op.problem.title}</p>
						<p class="mt-0.5 text-soft">{op.problem.hint}</p>
						{#if op.offer}
							{const offer = $derived(op.offer)}
							<button class="btn mt-3" onclick={() => control.run(service, offer)}>
								{offer === op.action ? notices.again : `${power[offer].label} …`}
							</button>
						{/if}
						<details class="mt-2 text-sm text-soft">
							<summary class="fold py-1">{general.original}</summary>
							<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{op.problem.detail}</p>
						</details>
					</div>
					<button class="icon-btn -m-2.5" aria-label={notices.close} onclick={() => control.dismiss(op.id)}><Close size={18} /></button>
				{/if}
			</div>
		</div>
	{/each}
</div>
