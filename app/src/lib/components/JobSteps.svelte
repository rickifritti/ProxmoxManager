<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Dot from '@lucide/svelte/icons/circle';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/circle-x';
	import { t } from '#lib/i18n/index.ts';
	import { stepsOf, stepState, type StepJob } from '#lib/updates.ts';

	let { job }: { job: StepJob } = $props();
	const text = t().updates;
</script>

<ol class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-x-6">
	{#each stepsOf(job) as step (step)}
		{const state = $derived(stepState(job, step))}
		<li class="flex items-center gap-1.5 text-sm {state === 'open' ? 'text-soft' : 'font-medium'}" aria-current={state === 'now' ? 'step' : undefined}>
			{#if state === 'done'}<Check size={16} class="shrink-0 text-good" aria-label={text.stepDone} />
			{:else if state === 'now'}<Loader size={16} class="shrink-0 animate-spin" aria-label={text.stepNow} />
			{:else if state === 'failed'}<X size={16} class="shrink-0 {job.state === 'failed' || job.state === 'running' ? 'text-bad' : 'text-warn'}" aria-label={text.stoppedHere} />
			{:else}<Dot size={16} class="shrink-0 opacity-40" aria-hidden="true" />{/if}
			{text.steps[step]}
		</li>
	{/each}
</ol>
