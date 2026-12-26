<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';

	/** The log of a task, read when it is shown. While the task is running, it goes on. */
	let { upid, running }: { upid: string; running: boolean } = $props();
	const text = t().tasks;

	let log = $state<string | null>(null);
	let box = $state<HTMLPreElement>();

	async function load(signal: AbortSignal) {
		try {
			const response = await fetch(`${resolve('/(app)/aufgaben/protokoll')}?upid=${encodeURIComponent(upid)}`, { signal });
			const body = (await response.json()) as { lines?: string[]; message?: string };
			log = body.lines ? body.lines.join('\n') || text.logEmpty : (body.message ?? '');
		} catch {
			if (signal.aborted) return;
			log ??= text.logFailed;
		}
		if (!running) return;
		await tick();
		// The newest lines are at the end.
		box?.scrollTo({ top: box.scrollHeight });
	}

	$effect(() => {
		const abort = new AbortController();
		void load(abort.signal);
		const timer = running ? setInterval(() => void load(abort.signal), 4_000) : undefined;
		return () => {
			clearInterval(timer);
			abort.abort();
		};
	});
</script>

<pre bind:this={box} class="max-h-72 overflow-auto rounded-xl bg-sunken p-4 text-sm wrap-anywhere whitespace-pre-wrap">{log ?? text.logLoading}</pre>
