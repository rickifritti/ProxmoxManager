<script lang="ts">
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import TaskRow from '#lib/components/TaskRow.svelte';
	import type { Task } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const tasks = $derived(data.home.ok ? data.home.value.tasks : []);
	const running = $derived(tasks.filter((task) => task.state === 'running'));
	const finished = $derived(tasks.filter((task) => task.state !== 'running').slice(0, 50));
	const titleOf = (task: Task) =>
		task.vmid === null ? null : (data.services.find((s) => s.vmid === task.vmid)?.title ?? `Dienst ${task.vmid}`);
</script>

<svelte:head><title>Aufgaben · ProxmoxManager</title></svelte:head>

{#if !data.home.ok}
	<ProblemCard problem={data.home.problem} large />
{:else}
	<div class="mx-auto max-w-3xl">
		<h1 class="text-3xl font-semibold tracking-tight">Aufgaben</h1>
		{#each [{ title: 'Läuft gerade', list: running, empty: 'Im Moment ist nichts zu tun.' }, { title: 'Zuletzt', list: finished, empty: 'Noch keine Aufgaben.' }] as group (group.title)}
			<section class="mt-8">
				<h2 class="section-title mb-3">{group.title}</h2>
				{#if group.list.length > 0}
					<ul class="card divide-y divide-line overflow-hidden">
						{#each group.list as task (task.upid)}<TaskRow {task} title={titleOf(task)} tech={data.tech} />{/each}
					</ul>
				{:else}
					<p class="text-soft">{group.empty}</p>
				{/if}
			</section>
		{/each}
	</div>
{/if}
