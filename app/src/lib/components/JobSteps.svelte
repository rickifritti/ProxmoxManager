<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Dot from '@lucide/svelte/icons/circle';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/circle-x';
	import { stepsOf, stepState, stepText, type StepJob } from '#lib/updates.ts';

	let { job }: { job: StepJob } = $props();
</script>

<ol class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-x-6">
	{#each stepsOf(job) as step (step)}
		{const state = $derived(stepState(job, step))}
		<li class="flex items-center gap-1.5 text-sm {state === 'open' ? 'text-soft' : 'font-medium'}" aria-current={state === 'now' ? 'step' : undefined}>
			{#if state === 'done'}<Check size={16} class="shrink-0 text-good" aria-label="Erledigt:" />
			{:else if state === 'now'}<Loader size={16} class="shrink-0 animate-spin" aria-label="Läuft:" />
			{:else if state === 'failed'}<X size={16} class="shrink-0 {job.state === 'failed' || job.state === 'running' ? 'text-bad' : 'text-warn'}" aria-label="Hier war Schluss:" />
			{:else}<Dot size={16} class="shrink-0 opacity-40" aria-hidden="true" />{/if}
			{stepText[step]}
		</li>
	{/each}
</ol>
