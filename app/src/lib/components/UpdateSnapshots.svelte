<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import { formatShortDate } from '#lib/format.ts';
	import type { UpdateSnapshot } from '#lib/types.ts';

	let { snapshots, days }: { snapshots: UpdateSnapshot[]; days: number } = $props();
	const text = t().backups.snapshots;
</script>

<section class="mt-8" aria-labelledby="snapshots">
	<h2 id="snapshots" class="section-title mb-3">{text.title}</h2>
	<ul class="card divide-y divide-line overflow-hidden">
		{#each snapshots as snapshot (`${snapshot.vmid}-${snapshot.deleteAt}`)}
			<li>
				<a class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken/50 sm:px-5" href={resolve('/(app)/dienst/[vmid=vmid]#update', { vmid: String(snapshot.vmid) })}>
					<span class="min-w-0 flex-1">
						<span class="flex flex-wrap items-baseline justify-between gap-x-3">
							<span><span class="font-medium wrap-anywhere">{snapshot.title}</span> <span class="text-sm text-soft">{text.before[snapshot.kind]}</span></span>
							<span class="text-sm text-soft">{text.deletedFrom(formatShortDate(snapshot.deleteAt))}</span>
						</span>
						{#if snapshot.problem}<span class="mt-0.5 block text-sm">{snapshot.problem.title}. {snapshot.problem.hint}</span>{/if}
					</span>
					<ChevronRight size={18} class="shrink-0 text-soft" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
	<p class="mt-2 px-1 text-sm text-soft">
		{text.hint(days)}
		<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen')}>{text.change}</a>
	</p>
</section>
