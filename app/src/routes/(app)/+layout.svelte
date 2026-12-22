<script lang="ts">
	import Drive from '@lucide/svelte/icons/hard-drive';
	import Grid from '@lucide/svelte/icons/layout-grid';
	import Settings from '@lucide/svelte/icons/settings';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const links = [
		{ href: resolve('/(app)'), label: 'Übersicht', icon: Grid },
		{ href: resolve('/(app)/speicher'), label: 'Speicher', icon: Drive },
		{ href: resolve('/(app)/einstellungen'), label: 'Einstellungen', icon: Settings }
	];
	const isCurrent = (href: string) =>
		href === '/'
			? page.url.pathname === '/' || page.url.pathname.startsWith('/dienst/')
			: page.url.pathname.startsWith(href);

	// Keeps the page current, but only while someone is looking at it.
	$effect(() => {
		let running = false;
		const update = async () => {
			if (document.hidden || running) return;
			running = true;
			await refreshAll().catch(() => undefined);
			running = false;
		};
		const timer = setInterval(update, 10_000);
		document.addEventListener('visibilitychange', update);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', update);
		};
	});
</script>

{#snippet nav(css: string, linkCss: string, size: number)}
	<nav class={css} aria-label="Hauptmenü">
		{#each links as { href, label, icon: Icon } (href)}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
			<a {href} aria-current={isCurrent(href) ? 'page' : undefined} class="{linkCss} {isCurrent(href) ? 'text-ink' : 'text-soft'}">
				<Icon {size} aria-hidden="true" />{label}
			</a>
		{/each}
	</nav>
{/snippet}

{#if data.demo}
	<form method="POST" action={resolve('/(app)/demo')} class="border-b border-line bg-sunken pt-[env(safe-area-inset-top)]">
		<div class="mx-auto flex max-w-6xl items-center gap-2 px-4 py-1.5 text-sm">
			<input type="hidden" name="csrf" value={data.csrf} />
			<label for="scenario" class="shrink-0 font-medium">Demo</label>
			<select id="scenario" name="scenario" class="min-h-9 min-w-0 rounded-lg border border-line bg-card px-2 text-base sm:text-sm" value={data.demo.current} onchange={(event) => event.currentTarget.form?.requestSubmit()}>
				{#each data.demo.scenarios as scenario (scenario.id)}
					<option value={scenario.id}>{scenario.label}</option>
				{/each}
			</select>
			<noscript><button class="btn">Zeigen</button></noscript>
		</div>
	</form>
{/if}

<header class="mx-auto hidden max-w-6xl items-center justify-between px-6 py-4 sm:flex">
	<a href={resolve('/(app)')} class="text-lg font-semibold">Heimnetz</a>
	{@render nav('flex gap-1', 'flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium hover:bg-sunken', 18)}
</header>

<main class="mx-auto max-w-6xl px-4 pt-6 pb-28 sm:px-6 sm:pb-16">
	{@render children()}
</main>

{@render nav(
	'fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] sm:hidden',
	'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium',
	22
)}
