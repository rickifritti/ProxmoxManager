<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import type { BackupInfo, Service } from '#lib/types.ts';
	import ServiceIcon from './ServiceIcon.svelte';

	let { services, backups }: { services: Service[]; backups: Record<number, BackupInfo> } = $props();
	const control = getControl();
	const { general, services: names } = t();
	let dialog = $state<HTMLDialogElement>();
	let picked = $state<number[]>([]);
	const affected = $derived(services.filter(({ vmid }) => control.choosing?.quiet?.vmids.includes(vmid)));
	const all = $derived(picked.length === affected.length);

	$effect(() => {
		if (control.choosing) {
			picked = [];
			dialog?.showModal();
		} else dialog?.close();
	});

	function save() {
		const chosen = affected.filter(({ vmid }) => picked.includes(vmid)).map(({ vmid, title }) => ({ vmid, title }));
		control.choosing = null;
		void control.quiet('noBackup', chosen);
	}
</script>

<dialog
	bind:this={dialog}
	class="floating m-auto w-[calc(100%-2rem)] max-w-md p-6"
	aria-labelledby="quiet-title"
	aria-describedby="quiet-text"
	onclose={() => (control.choosing = null)}
>
	<h2 id="quiet-title" class="text-xl font-semibold">{names.quiet.title}</h2>
	<p id="quiet-text" class="mt-2 text-soft">{names.quiet.text}</p>
	<ul class="-mx-2 mt-4 max-h-[45dvh] overflow-y-auto">
		{#each affected as service (service.vmid)}
			<li>
				<label class="flex min-h-12 items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-sunken">
					<input class="size-6 shrink-0 accent-accent" type="checkbox" value={service.vmid} bind:group={picked} />
					<span class="shrink-0 text-soft"><ServiceIcon name={service.icon} size={20} /></span>
					<span class="min-w-0 flex-1 font-medium wrap-anywhere">{service.title}</span>
					<span class="shrink-0 text-sm text-soft">{backups[service.vmid]?.label}</span>
				</label>
			</li>
		{/each}
	</ul>
	<button class="mt-2 min-h-11 text-soft underline decoration-line underline-offset-4 hover:decoration-soft" onclick={() => (picked = all ? [] : affected.map(({ vmid }) => vmid))}>
		{all ? names.quiet.none : names.quiet.all}
	</button>
	<div class="mt-4 grid grid-cols-2 gap-3">
		<button class="btn" onclick={() => (control.choosing = null)}>{general.cancel}</button>
		<button class="btn btn-main" disabled={picked.length === 0} onclick={save}>{general.apply}</button>
	</div>
</dialog>
