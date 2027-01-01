<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';

	let { vmid, job }: { vmid: number; job: string } = $props();
	const { panel } = t().updates;

	const MAX_CHARS = 400_000;
	let text = $state('');
	let ended = $state(false);
	let note = $state('');
	let box = $state<HTMLPreElement>();

	// The page gets new data every second. Derived, so that the log only starts again for another job.
	const address = $derived(resolve('/(app)/dienst/[vmid=vmid]/protokoll/[job=job]', { vmid: String(vmid), job }));

	$effect(() => {
		const source = new EventSource(address);
		text = '';
		note = '';
		ended = false;
		source.onmessage = (event) => {
			// Follow new lines, unless someone has scrolled up to read.
			const follow = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
			text = (text + (JSON.parse(event.data as string) as string)).slice(-MAX_CHARS);
			if (follow) requestAnimationFrame(() => box?.scrollTo({ top: box.scrollHeight }));
		};
		source.addEventListener('ende', (event) => {
			note = JSON.parse((event as MessageEvent<string>).data) as string;
			ended = true;
			source.close();
		});
		return () => source.close();
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- It scrolls, so the keyboard has to reach it. -->
<pre bind:this={box} tabindex="0" role="log" aria-label={panel.log} class="max-h-80 overflow-auto rounded-xl bg-sunken p-4 text-sm wrap-anywhere whitespace-pre-wrap">{text || (ended ? panel.logEmpty : panel.logLoading)}{note}</pre>
