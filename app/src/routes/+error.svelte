<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { t } from '#lib/i18n/index.ts';

	const text = t().general.errorPage;
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>
<main class="mx-auto max-w-lg px-4 py-20">
	<h1 class="text-3xl font-semibold tracking-tight">
		{page.status === 404 ? text.notFound : text.failed}
	</h1>
	<p class="mt-2 text-soft">
		{page.status === 404 && page.error?.message === 'Not Found'
			? text.noPage
			: page.error?.message}
	</p>
	<a class="btn btn-main mt-6" href={resolve('/(app)')}>{text.home}</a>
</main>
