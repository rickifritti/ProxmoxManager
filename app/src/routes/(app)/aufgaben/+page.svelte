<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/circle-x';
	import { t } from '#lib/i18n/index.ts';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import TaskRow from '#lib/components/TaskRow.svelte';
	import { formatDay, formatMoment } from '#lib/format.ts';
	import { groupState, groupTasks, taskName } from '#lib/tasks.ts';
	import type { Task } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = t().tasks;
	const home = $derived(data.home.ok ? data.home.value : null);
	const tasks = $derived(home?.tasks ?? []);
	const running = $derived(tasks.filter((task) => task.state === 'running'));
	const finished = $derived(groupTasks(tasks.filter((task) => task.state !== 'running')));

	const isFailed = (group: Task[]) => groupState(group) === 'failed';
	const failed = $derived(finished.filter(isFailed));
	const fresh = $derived(failed.filter((group) => group[0]!.startedAt > Date.now() / 1000 - 86_400));

	const filters = [
		{ id: 'all', test: () => true },
		{ id: 'failed', test: isFailed },
		{ id: 'backups', test: (group: Task[]) => group[0]!.type === 'vzdump' }
	] as const;
	let chosen = $state<(typeof filters)[number]['id']>('all');
	const filter = $derived(filters.find((entry) => entry.id === chosen)!);
	const days = $derived.by(() => {
		const found: { title: string; groups: Task[][] }[] = [];
		for (const group of finished.filter(filter.test).slice(0, 50)) {
			const title = formatDay(group[0]!.startedAt);
			if (found.at(-1)?.title === title) found.at(-1)!.groups.push(group);
			else found.push({ title, groups: [group] });
		}
		return found;
	});

	const now = $derived.by(() => {
		// Work in progress is no error, even if something failed before.
		if (running.length > 0) return { icon: Loader, css: 'animate-spin text-warn-fill', color: 'var(--warn-fill)', title: text.running(running.length) };
		if (fresh.length > 0) return { icon: X, css: 'text-bad', color: 'var(--bad)', title: text.idle };
		return { icon: Check, css: 'text-good', color: 'var(--good)', title: text.idle };
	});
	/** A job names no service. Which one it is at, is known from the lock of the service. */
	const savingOf = (task: Task) =>
		task.type === 'vzdump' && task.vmid === null
			? (home?.services ?? []).filter((service) => service.node === task.node && home?.backups[service.vmid]?.running).map((service) => service.title)
			: [];
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
{:else}
	<div>
		<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>

		<section class="card lit mt-5" aria-label={text.status} style:--glow={now.color}>
			<div class="flex flex-wrap items-center gap-x-4 gap-y-3 p-5 sm:p-6">
				<now.icon size={32} class="shrink-0 {now.css}" aria-hidden="true" />
				<div class="min-w-0 flex-1">
					<h2 class="text-xl font-semibold tracking-tight text-balance sm:text-2xl">{now.title}</h2>
					{#if fresh.length > 0}
						<p class="mt-0.5 text-soft">{text.failedToday(fresh.length)}</p>
					{:else if finished[0]}
						<p class="mt-0.5 text-soft">{text.latest(taskName(finished[0][0]!.type), formatMoment(finished[0][0]!.startedAt))}</p>
					{/if}
				</div>
				{#if fresh.length > 0 && chosen !== 'failed'}<button type="button" class="btn max-sm:w-full" onclick={() => (chosen = 'failed')}>{text.showFailed}</button>{/if}
			</div>
			{#if running.length > 0}
				<ul class="divide-y divide-line border-t border-line">
					{#each running as task (task.upid)}<TaskRow tasks={[task]} results={data.results} services={data.services} saving={savingOf(task)} tech={data.tech} />{/each}
				</ul>
			{/if}
		</section>

		<div class="mt-8 flex flex-wrap items-center justify-between gap-3">
			<h2 class="section-title">{text.recent}</h2>
			<div class="flex gap-1 rounded-xl bg-sunken p-1 max-sm:w-full" role="group" aria-label={text.filterLabel}>
				{#each filters as entry (entry.id)}
					<button type="button" aria-pressed={chosen === entry.id} onclick={() => (chosen = entry.id)} class="min-h-10 rounded-lg px-3 text-sm font-medium max-sm:flex-auto sm:px-4 {chosen === entry.id ? 'bg-card' : 'text-soft'}">{text.filters[entry.id]}{entry.id === 'failed' && failed.length > 0 ? ` · ${failed.length}` : ''}</button>
				{/each}
			</div>
		</div>
		{#each days as day (day.title)}
			<section class="mt-5" aria-label={day.title}>
				<h3 class="group-title">{day.title}</h3>
				<ul class="card divide-y divide-line overflow-hidden">
					{#each day.groups as group (group[0]!.upid)}<TaskRow tasks={group} results={data.results} services={data.services} tech={data.tech} />{/each}
				</ul>
			</section>
		{:else}
			<p class="mt-5 text-soft">{text.empty[filter.id]}</p>
		{/each}
	</div>
{/if}
