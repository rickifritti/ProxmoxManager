<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import BrandRing from '#lib/components/BrandRing.svelte';
	import { t } from '#lib/i18n/index.ts';

	const text = t().general.errorPage;
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>
<main class="backdrop mx-auto flex min-h-[80dvh] max-w-md flex-col items-center justify-center px-4 py-10 text-center">
	<BrandRing color={page.status === 404 ? 'var(--ink-soft)' : 'var(--bad)'}><span class="text-2xl font-semibold tracking-tight" aria-hidden="true">{page.status}</span></BrandRing>
	<h1 class="mt-7 text-3xl font-semibold tracking-tight">
		{page.status === 404 ? text.notFound : text.failed}
	</h1>
	<p class="mt-2 text-soft text-balance">
		{page.status === 404 && page.error?.message === 'Not Found'
			? text.noPage
			: page.error?.message}
	</p>
	<a class="btn btn-main mt-6" href={resolve('/(app)')}>{text.home}</a>
</main>
