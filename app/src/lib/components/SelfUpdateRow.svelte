<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { getControl } from '#lib/control.svelte.ts';
	import { formatMoment } from '#lib/format.ts';
	import { t } from '#lib/i18n/index.ts';
	import { sendSelfUpdate } from '#lib/self-update.ts';
	import type { SelfUpdateView } from '#lib/types.ts';
	import { isBeta } from '#lib/version.ts';

	let { info, csrf }: { info: SelfUpdateView; csrf: string } = $props();
	const control = getControl();
	const text = t().version;
	const latest = $derived(info.newer[0]);
	let checking = $state(false);
	let message = $state<string | null>(null);
	let dialog = $state<HTMLDialogElement>();

	async function send(action: 'check' | 'beta-on' | 'beta-off') {
		checking = true;
		message = await sendSelfUpdate(action, csrf);
		await refreshAll();
		checking = false;
	}
	function toggle(event: Event & { currentTarget: HTMLInputElement }) {
		if (info.beta) return void send('beta-off');
		// Stays off until the user has read what it means.
		event.currentTarget.checked = false;
		dialog?.showModal();
	}
	function turnOn() {
		dialog?.close();
		void send('beta-on');
	}
</script>

<div>
	<div class="divide-y divide-line">
		<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-3 sm:px-6">
			<div class="min-w-0">
				<p class="font-medium">{text.version(info.version)}</p>
				<p class="text-sm text-soft" role="status">
					{#if message}<span class="text-bad">{message}</span>
					{:else if latest}{text.available(latest.version)}
					{:else if info.checkedAt}{text.checked(formatMoment(info.checkedAt))}
					{:else}{text.unchecked}{/if}
				</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<button type="button" class="btn" disabled={checking} onclick={() => send('check')}>{checking ? t().general.checking : text.check}</button>
				{#if latest}<button type="button" class="btn btn-main" onclick={() => (control.updatingSelf = true)}>{text.show}</button>{/if}
			</div>
		</div>
		<label class="flex items-center justify-between gap-4 px-5 py-3 sm:px-6">
			<span>
				<span class="block font-medium">{text.beta.label}</span>
				<span class="block text-sm text-soft">{!info.beta && isBeta(info.version) ? text.beta.stays(info.version) : text.beta.hint}</span>
			</span>
			<input class="switch" type="checkbox" checked={info.beta} disabled={checking} onchange={toggle} />
		</label>
	</div>

	<dialog bind:this={dialog} class="floating m-auto w-[calc(100%-2rem)] max-w-md p-6" aria-labelledby="beta-title" aria-describedby="beta-text">
		<h2 id="beta-title" class="text-xl font-semibold">{text.beta.title}</h2>
		<ul id="beta-text" class="mt-3 grid list-disc gap-2 pl-5 text-soft">
			{#each text.beta.points as point (point)}<li>{point}</li>{/each}
		</ul>
		<div class="mt-6 grid grid-cols-2 gap-3">
			<!-- svelte-ignore a11y_autofocus -->
			<button type="button" class="btn" autofocus onclick={() => dialog?.close()}>{t().general.cancel}</button>
			<button type="button" class="btn btn-main" onclick={turnOn}>{text.beta.turnOn}</button>
		</div>
	</dialog>
</div>
