<script lang="ts">
	import Info from '@lucide/svelte/icons/info';
	import { agentDoes, agentReads, sortPrivileges } from '#lib/agent-rights.ts';
	import { t } from '#lib/i18n/index.ts';

	/** What the API key of the app may do. null: Proxmox did not tell. */
	let { privileges }: { privileges: string[] | null } = $props();
	const text = t().agent.rights;
	const key = $derived(privileges && sortPrivileges(privileges));
	let dialog = $state<HTMLDialogElement>();

	const does = (Object.keys(agentDoes) as (keyof typeof agentDoes)[]).map((id) => ({ label: text.does[id], commands: agentDoes[id] }));
	const reads = (Object.keys(agentReads) as (keyof typeof agentReads)[]).map((id) => ({ label: text.reads[id], commands: agentReads[id] }));
</script>

<button type="button" class="btn mt-4" onclick={() => dialog?.showModal()}><Info size={18} aria-hidden="true" />{text.title}</button>

<dialog bind:this={dialog} class="floating m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden open:flex" aria-labelledby="rights-title">
	<!-- Can be scrolled with the keyboard too -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="min-h-0 overflow-y-auto p-6 outline-none" role="region" aria-labelledby="rights-title" tabindex="0">
		<h2 id="rights-title" class="text-xl font-semibold">{text.title}</h2>
		<p class="mt-2 text-soft">{text.root}</p>
		{@render list(text.doesTitle, does)}
		{@render list(text.readsTitle, reads)}
		<h3 class="mt-6 font-semibold">{text.neverTitle}</h3>
		<ul class="mt-2 grid list-disc gap-1 pl-5">
			{#each text.never as entry (entry)}<li>{entry}</li>{/each}
		</ul>
		<h3 class="mt-6 font-semibold">{text.key.title}</h3>
		<p class="mt-1 text-sm text-soft">{text.key.about}</p>
		{#if key}
			<ul class="mt-2 divide-y divide-line">
				{#each key.used as name (name)}<li class="py-2">{text.key.used[name]}<code class="block text-sm text-soft">{name}</code></li>{/each}
			</ul>
			{#if key.more.length > 0}<p class="mt-2 text-sm wrap-anywhere">{text.key.more} <code class="text-soft">{key.more.join(', ')}</code></p>{/if}
		{:else}<p class="mt-2">{text.key.unknown}</p>{/if}
	</div>
	<div class="border-t border-line p-4"><button type="button" class="btn w-full" onclick={() => dialog?.close()}>{t().general.close}</button></div>
</dialog>

{#snippet list(title: string, entries: { label: string; commands: readonly string[] }[])}
	<h3 class="mt-6 font-semibold">{title}</h3>
	<ul class="mt-1 divide-y divide-line">
		{#each entries as { label, commands } (label)}
			<li class="py-2">{label}{#each commands as command (command)}<code class="block text-sm wrap-anywhere text-soft">{command}</code>{/each}</li>
		{/each}
	</ul>
{/snippet}
