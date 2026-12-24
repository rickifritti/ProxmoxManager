<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { resolve } from '$app/paths';
	import { formatShortDate } from '#lib/format.ts';
	import type { UpdateSnapshot } from '#lib/types.ts';

	let { snapshots, days }: { snapshots: UpdateSnapshot[]; days: number } = $props();
</script>

<section class="mt-8" aria-labelledby="snapshots">
	<h2 id="snapshots" class="section-title mb-3">Snapshots von Updates</h2>
	<ul class="card divide-y divide-line overflow-hidden">
		{#each snapshots as snapshot (`${snapshot.vmid}-${snapshot.deleteAt}`)}
			<li>
				<a class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken/50 sm:px-5" href={resolve('/(app)/dienst/[vmid=vmid]#update', { vmid: String(snapshot.vmid) })}>
					<span class="min-w-0 flex-1">
						<span class="flex flex-wrap items-baseline justify-between gap-x-3">
							<span><span class="font-medium wrap-anywhere">{snapshot.title}</span> <span class="text-sm text-soft">vor dem {snapshot.kind === 'os' ? 'OS-Update' : 'App-Update'}</span></span>
							<span class="text-sm text-soft">Wird ab {formatShortDate(snapshot.deleteAt)} gelöscht</span>
						</span>
						{#if snapshot.problem}<span class="mt-0.5 block text-sm">{snapshot.problem.title}. {snapshot.problem.hint}</span>{/if}
					</span>
					<ChevronRight size={18} class="shrink-0 text-soft" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
	<p class="mt-2 px-1 text-sm text-soft">
		Tippe einen an, um den Stand vor dem Update zurückzuholen. Die App löscht ihn nach {days === 1 ? 'einem Tag' : `${days} Tagen`}.
		<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen')}>Ändern</a>
	</p>
</section>
