<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<svelte:head><title>Fehler · ProxmoxManager</title></svelte:head>
<main class="mx-auto max-w-lg px-4 py-20">
	<h1 class="text-3xl font-semibold tracking-tight">
		{page.status === 404 ? 'Hier ist nichts' : 'Das hat nicht geklappt'}
	</h1>
	<p class="mt-2 text-soft">
		{page.status === 404 && page.error?.message === 'Not Found'
			? 'Diese Seite gibt es nicht.'
			: page.error?.message}
	</p>
	<a class="btn btn-main mt-6" href={resolve('/(app)')}>Zur Übersicht</a>
</main>
