<script lang="ts">
	import Activity from '@lucide/svelte/icons/activity';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import Drive from '@lucide/svelte/icons/hard-drive';
	import Grid from '@lucide/svelte/icons/layout-grid';
	import User from '@lucide/svelte/icons/circle-user-round';
	import Search from '@lucide/svelte/icons/search';
	import Settings from '@lucide/svelte/icons/settings';
	import Shield from '@lucide/svelte/icons/shield-check';
	import { onNavigate, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { t } from '#lib/i18n/index.ts';
	import ConfirmStop from '#lib/components/ConfirmStop.svelte';
	import Notices from '#lib/components/Notices.svelte';
	import SelfUpdateDialog from '#lib/components/SelfUpdateDialog.svelte';
	import SearchDialog from '#lib/components/SearchDialog.svelte';
	import { watchUse } from '#lib/use.ts';
	import { isBeta } from '#lib/version.ts';
	import { Control, setControl } from '#lib/control.svelte.ts';
	import type { HostUpdate, SecurityInfo } from '#lib/types.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const control = setControl(new Control(() => data.csrf));

	const { menu } = t();
	const links = [
		{ id: 'overview', href: resolve('/(app)'), label: menu.overview, icon: Grid },
		{ id: 'updates', href: resolve('/(app)/updates'), label: menu.updates, icon: Update },
		{ id: 'schedules', href: resolve('/(app)/zeitplaene'), label: menu.schedules, icon: CalendarClock },
		{ id: 'backups', href: resolve('/(app)/backups'), label: menu.backups, icon: Shield },
		{ id: 'tasks', href: resolve('/(app)/aufgaben'), label: menu.tasks, icon: Activity },
		{ id: 'storage', href: resolve('/(app)/speicher'), label: menu.storage, icon: Drive }
	];
	const isCurrent = (href: string) =>
		href === '/'
			? page.url.pathname === '/' || /^\/(dienst|host)\//.test(page.url.pathname)
			: page.url.pathname.startsWith(href);

	// A short fade from page to page. The menu stays where it is, see app.css.
	onNavigate(({ complete, from, to }) => {
		if (!document.startViewTransition || from?.url.pathname === to?.url.pathname || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return new Promise((ready) => {
			document.startViewTransition(async () => {
				ready();
				await complete;
			});
		});
	});

	$effect(() => watchUse(() => data.csrf));

	// Keeps the page current while someone is looking at it, and faster while something happens.
	const checking = $derived([
		...Object.values((page.data.security ?? {}) as Record<number, SecurityInfo>),
		...((page.data.hostUpdates ?? []) as HostUpdate[]).map((host) => host.security)
	].some((info) => info?.state === 'checking'));
	const eager = $derived(
		checking || data.bulkActive || data.services.some((s) => s.busy || s.updating) || data.operations.some((op) => op.state === 'running')
	);
	$effect(() => {
		let running = false;
		const update = async () => {
			if (document.hidden || running || control.restarting) return;
			running = true;
			await refreshAll().catch(() => undefined);
			running = false;
		};
		const timer = setInterval(update, eager ? 1_000 : 10_000);
		document.addEventListener('visibilitychange', update);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', update);
		};
	});
</script>

{#snippet nav(css: string, linkCss: string, size: number)}
	<nav class={css} aria-label={menu.label}>
		{#each links as { id, href, label, icon: Icon } (id)}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
			<a {href} aria-current={isCurrent(href) ? 'page' : undefined} class="{linkCss} {isCurrent(href) ? 'text-ink' : 'text-soft hover:text-ink'}">
				<span class="relative {isCurrent(href) ? 'text-accent' : ''}">
					<Icon {size} aria-hidden="true" />
					{#if (id === 'tasks' && data.runningTasks > 0) || (id === 'updates' && data.bulkActive)}
						<span class="absolute -top-1 -right-1 size-2 rounded-full bg-accent ring-2 ring-page"></span>
					{/if}
				</span>
				{label}{#if id === 'tasks' && data.runningTasks > 0}<span class="sr-only">, {menu.tasksRunning(data.runningTasks)}</span>{/if}{#if id === 'updates' && data.bulkActive}<span class="sr-only">, {menu.runActive}</span>{/if}
			</a>
		{/each}
	</nav>
{/snippet}

{#if data.demo}
	<form method="POST" action={resolve('/(app)/demo')} class="border-b border-line pt-[env(safe-area-inset-top)] print:hidden">
		<div class="mx-auto flex max-w-6xl items-center gap-2 px-4 py-1 text-sm text-soft sm:px-6">
			<input type="hidden" name="csrf" value={data.csrf} />
			<label for="scenario" class="shrink-0">{menu.demo.label}</label>
			<select id="scenario" name="scenario" class="min-h-9 min-w-0 bg-transparent text-base font-medium text-ink sm:text-sm" value={data.demo.current} onchange={(event) => event.currentTarget.form?.requestSubmit()}>
				{#each data.demo.scenarios as scenario (scenario.id)}
					<option value={scenario.id}>{scenario.label}</option>
				{/each}
			</select>
			<noscript><button class="btn">{menu.demo.show}</button></noscript>
		</div>
	</form>
{/if}

<header class="print:hidden sticky top-0 z-20 [view-transition-name:header] bg-page/85 backdrop-blur-lg {data.demo ? '' : 'pt-[env(safe-area-inset-top)]'}">
	<div class="mx-auto flex max-w-6xl items-center gap-1 px-4 py-2 min-[360px]:gap-2 sm:px-6 sm:py-3">
		<a href={resolve('/(app)')} class="relative mr-auto font-semibold tracking-tight min-[360px]:text-lg lg:mr-6">Proxmox<span class="text-accent">Manager</span> {#if data.selfUpdate && isBeta(data.selfUpdate.version)}<span class="absolute top-full right-0 -mt-1 text-[0.6875rem] leading-none tracking-normal text-accent">Beta</span>{/if}</a>
		{@render nav('mr-auto hidden lg:flex xl:gap-1', 'flex min-h-11 items-center gap-2 rounded-xl px-2 text-[0.9375rem] xl:px-3 font-medium', 18)}
		<button class="btn min-h-10 px-3 font-normal text-soft" onclick={() => (control.searching = true)} aria-label={menu.search.button}>
			<Search size={18} aria-hidden="true" />
			<span class="hidden sm:inline lg:hidden xl:inline">{menu.search.button}</span>
			<kbd class="hidden font-sans text-xs sm:inline lg:hidden xl:inline" aria-hidden="true">{data.apple ? '⌘K' : menu.search.key}</kbd>
		</button>
		<a class="icon-btn {isCurrent(resolve('/(app)/einstellungen')) ? 'text-accent' : ''}" href={resolve('/(app)/einstellungen')} aria-label={menu.settings} title={menu.settings} aria-current={isCurrent(resolve('/(app)/einstellungen')) ? 'page' : undefined}>
			<Settings size={20} aria-hidden="true" />
		</a>
		<a class="icon-btn {isCurrent(resolve('/(app)/konto')) ? 'text-accent' : ''}" href={resolve('/(app)/konto')} aria-label={menu.account} title={menu.account} aria-current={isCurrent(resolve('/(app)/konto')) ? 'page' : undefined}>
			<User size={20} aria-hidden="true" />
		</a>
	</div>
</header>

<main class="mx-auto max-w-6xl px-4 pt-6 pb-32 sm:px-6 sm:pt-8 lg:pb-20 print:max-w-none print:p-0">
	{@render children()}
</main>

{@render nav(
	'print:hidden [view-transition-name:tabs] fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden',
	'flex min-h-14 flex-auto px-0.5 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium min-[375px]:text-xs',
	22
)}

<Notices operations={data.operations} services={data.services} />
<ConfirmStop />
{#if data.selfUpdate}<SelfUpdateDialog info={data.selfUpdate} csrf={data.csrf} />{/if}
<SearchDialog services={data.services} hosts={data.hosts} />
