<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatShortDate } from '#lib/format.ts';
	import type { UpdateSnapshot } from '#lib/types.ts';

	let { snapshots, days }: { snapshots: UpdateSnapshot[]; days: number } = $props();
</script>

<section class="mt-8" aria-labelledby="snapshots">
	<h2 id="snapshots" class="section-title">Snapshots von Updates</h2>
	<p class="mt-0.5 mb-3 text-sm text-soft">Damit holst du beim Dienst den Stand vor dem Update zurück.</p>
	<ul class="card divide-y divide-line">
		{#each snapshots as snapshot (`${snapshot.vmid}-${snapshot.name}-${snapshot.deleteAt}`)}
			<li class="relative px-4 py-3 transition-colors first:rounded-t-[1.25rem] last:rounded-b-[1.25rem] hover:bg-sunken/50 sm:px-5">
				<div class="flex flex-wrap items-baseline justify-between gap-x-3">
					<a class="font-medium wrap-anywhere after:absolute after:inset-0" href={resolve('/(app)/dienst/[vmid=vmid]#update', { vmid: String(snapshot.vmid) })}>{snapshot.title}</a>
					<p class="text-sm text-soft">Wird ab {formatShortDate(snapshot.deleteAt)} gelöscht</p>
				</div>
				<p class="font-mono text-sm text-soft wrap-anywhere">{snapshot.name}</p>
				{#if snapshot.problem}<p class="mt-0.5 text-sm">{snapshot.problem.title}. {snapshot.problem.hint}</p>{/if}
			</li>
		{/each}
	</ul>
	<p class="mt-2 px-1 text-sm text-soft">
		Die App behält höchstens einen pro Container und löscht ihn nach {days === 1 ? 'einem Tag' : `${days} Tagen`}. Deine eigenen Snapshots fasst sie nie an.
		<a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen')}>Ändern</a>
	</p>
</section>
