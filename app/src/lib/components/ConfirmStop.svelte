<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import { getControl } from '#lib/control.svelte.ts';

	const control = getControl();
	const names = t().services;
	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		if (control.confirming) dialog?.showModal();
		else dialog?.close();
	});
</script>

<dialog
	bind:this={dialog}
	class="floating m-auto w-[calc(100%-2rem)] max-w-md p-6"
	aria-labelledby="stop-title"
	aria-describedby="stop-text"
	onclose={() => (control.confirming = null)}
>
	<h2 id="stop-title" class="text-xl font-semibold wrap-anywhere">
		{names.confirmStop.title(control.confirming?.title ?? '')}
	</h2>
	<p id="stop-text" class="mt-2 text-soft">
		{names.confirmStop.text}
	</p>
	<div class="mt-6 grid grid-cols-2 gap-3">
		<!-- svelte-ignore a11y_autofocus -->
		<button class="btn" autofocus onclick={() => (control.confirming = null)}>{t().general.cancel}</button>
		<button class="btn btn-bad" onclick={() => control.confirmStop()}>{names.power.stop.label}</button>
	</div>
</dialog>
