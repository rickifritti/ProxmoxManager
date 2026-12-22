<script lang="ts">
	import { getControl } from '#lib/control.svelte.ts';

	const control = getControl();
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
		{control.confirming?.title} hart stoppen?
	</h2>
	<p id="stop-text" class="mt-2 text-soft">
		Das wirkt wie Stecker ziehen. Was gerade nicht gespeichert ist, geht verloren, und Datenbanken können
		beschädigt werden. Sicherer ist Herunterfahren.
	</p>
	<div class="mt-6 grid grid-cols-2 gap-3">
		<!-- svelte-ignore a11y_autofocus -->
		<button class="btn" autofocus onclick={() => (control.confirming = null)}>Abbrechen</button>
		<button class="btn btn-bad" onclick={() => control.confirmStop()}>Hart stoppen</button>
	</div>
</dialog>
