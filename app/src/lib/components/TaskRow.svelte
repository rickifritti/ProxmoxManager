<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Check from '@lucide/svelte/icons/circle-check';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import TaskLog from '#lib/components/TaskLog.svelte';
	import { formatShortDate, formatSpan, formatTime } from '#lib/format.ts';
	import { groupState, taskName, taskReason } from '#lib/tasks.ts';
	import type { Service, Task, TaskResults } from '#lib/types.ts';

	interface Props {
		/** One task, or the backup job of several hosts */
		tasks: Task[];
		results: TaskResults;
		services: Pick<Service, 'vmid' | 'title'>[];
		/** Services whose backup is being made at this moment */
		saving?: string[];
		/** On the page of this service, its name and the link to it are left out. */
		here?: number | null;
		/** With the day, where the rows are not sorted by days */
		dated?: boolean;
		tech?: boolean;
	}
	let { tasks, results, services, saving = [], here = null, dated = false, tech = false }: Props = $props();
	const text = t().tasks;
	const servicesText = (count: number) => t().general.services(count);

	const looks = {
		running: { icon: Loader, css: 'animate-spin text-soft' },
		ok: { icon: Check, css: 'text-good' },
		warnings: { icon: Warn, css: 'text-warn' },
		failed: { icon: X, css: 'text-bad' }
	};
	let open = $state(false);

	const first = $derived(tasks[0]!);
	const outcome = $derived(groupState(tasks));
	const look = $derived(looks[outcome]);
	const nameOf = (vmid: number) => services.find((service) => service.vmid === vmid)?.title ?? t().services.notices.service(vmid);
	const guests = $derived(first.vmid === null ? tasks.flatMap((task) => results[task.upid] ?? []) : []);
	const failed = $derived(guests.filter((guest) => !guest.ok));

	const subject = $derived.by(() => {
		if (first.vmid !== null) return first.vmid === here ? null : nameOf(first.vmid);
		if (saving.length > 0) return saving.join(', ');
		return guests.length === 0 ? null : guests.length === 1 ? nameOf(guests[0]!.vmid) : servicesText(guests.length);
	});
	/** Of a single service, its own message says more than the one of the whole task. */
	const errorOf = (task: Task) => (task.vmid === null ? null : results[task.upid]?.find((guest) => !guest.ok)?.error) ?? task.result;
	const summary = $derived.by(() => {
		if (outcome !== 'failed') return text.states[outcome];
		if (failed.length > 0) {
			const names = failed.length > 3 ? servicesText(failed.length) : failed.map((guest) => nameOf(guest.vmid)).join(', ');
			return text.failed(names);
		}
		const broken = tasks.find((task) => task.state === 'failed')!;
		return text.failed(taskReason(broken.type, errorOf(broken)).replace(/\.$/, ''));
	});
	const troubleFirst = $derived(tasks.toSorted((a, b) => Number(b.state === 'failed') - Number(a.state === 'failed')));
	const startedAt = $derived(Math.min(...tasks.map((task) => task.startedAt)));
	const span = $derived.by(() => {
		if (outcome === 'running') return text.since(formatSpan(Math.max(0, Date.now() / 1000 - startedAt)));
		return formatSpan(Math.max(...tasks.map((task) => task.endedAt ?? task.startedAt)) - startedAt);
	});
</script>

<li>
	<details class="group" bind:open>
		<summary class="flex min-h-16 list-none items-center gap-3 px-4 py-3 hover:bg-sunken/50 sm:px-5 [&::-webkit-details-marker]:hidden">
			<look.icon size={20} class="shrink-0 {look.css}" aria-hidden="true" />
			<span class="min-w-0 flex-1">
				<span class="block font-medium wrap-anywhere">{taskName(first.type)}{subject ? ` · ${subject}` : ''}</span>
				<span class="block text-sm wrap-anywhere text-soft">
					<span class={outcome === 'failed' ? 'text-ink' : ''}>{summary}</span> · {#each tasks as task, index (task.upid)}{index > 0 ? ', ' : ''}<span class="whitespace-nowrap">{task.node}</span>{/each}{tech ? ` · ${first.user}` : ''}
				</span>
			</span>
			<span class="shrink-0 text-right text-sm text-soft tabular-nums">{dated ? formatShortDate(startedAt) : formatTime(startedAt)}<br />{span}</span>
			<ChevronDown size={18} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
		</summary>
		{#if open}
			<div class="grid gap-5 px-4 pt-1 pb-4 sm:px-5">
				{#each troubleFirst as task (task.upid)}{@render part(task)}{/each}
			</div>
		{/if}
	</details>
</li>

{#snippet link(vmid: number)}
	{#if services.some((service) => service.vmid === vmid)}
		<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(vmid) })}>{nameOf(vmid)}</a>
	{:else}{nameOf(vmid)}{/if}
{/snippet}

{#snippet part(task: Task)}
	{const own = $derived(task.vmid === null ? (results[task.upid] ?? []) : [])}
	{const bad = $derived(own.filter((guest) => !guest.ok))}
	{const good = $derived(own.filter((guest) => guest.ok))}
	{const error = $derived(task.state === 'failed' && bad.length === 0 ? errorOf(task) : null)}
	<div class="grid gap-3 not-first:border-t not-first:border-line not-first:pt-4">
		{#if tasks.length > 1}<h3 class="font-medium">{task.node}</h3>{/if}
		{#each bad as guest (guest.vmid)}
			<div class="flex gap-2">
				<X size={18} class="mt-0.75 shrink-0 text-bad" aria-hidden="true" />
				<div class="min-w-0">
					<p>{@render link(guest.vmid)}: {taskReason('vzdump', guest.error)}</p>
					{#if guest.error && taskReason('vzdump', guest.error) !== guest.error}<p class="text-sm wrap-anywhere text-soft">{text.fromProxmox(guest.error)}</p>{/if}
				</div>
			</div>
		{/each}
		{#if good.length > 0}
			<div class="flex gap-2">
				<Check size={18} class="mt-0.75 shrink-0 text-good" aria-hidden="true" />
				<p class="min-w-0">{#each good as guest, index (guest.vmid)}{index > 0 ? ', ' : ''}{@render link(guest.vmid)}{/each}</p>
			</div>
		{/if}
		{#if error && taskReason(task.type, error) !== error}<p class="text-sm wrap-anywhere text-soft">{text.fromProxmox(error)}</p>{/if}
		{#if own.length > 0}
			<details>
				<summary class="w-fit py-1 text-sm text-soft">{tasks.length > 1 ? text.logOf(task.node) : text.log}</summary>
				<div class="mt-2"><TaskLog upid={task.upid} running={task.state === 'running'} /></div>
			</details>
		{:else}
			<TaskLog upid={task.upid} running={task.state === 'running'} />
		{/if}
		{#if task.vmid !== null && task.vmid !== here && services.some((service) => service.vmid === task.vmid)}
			<a class="btn w-fit" href={resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(task.vmid) })}>{text.openService(nameOf(task.vmid))}<ChevronRight size={18} aria-hidden="true" /></a>
		{/if}
	</div>
{/snippet}
