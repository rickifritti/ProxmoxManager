<script lang="ts">
	import Enter from '@lucide/svelte/icons/corner-down-left';
	import Search from '@lucide/svelte/icons/search';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import { getControl } from '#lib/control.svelte.ts';
	import { buildEntries, search, type SearchEntry } from '#lib/search.ts';
	import type { Service } from '#lib/types.ts';
	import PowerIcon from './PowerIcon.svelte';
	import ServiceMark from './ServiceMark.svelte';

	let { services, hosts }: { services: Service[]; hosts: string[] } = $props();
	const control = getControl();
	const text = t().menu.search;
	let dialog = $state<HTMLDialogElement>();
	let query = $state('');
	/** The chosen entry is kept by id, so fresh data cannot move the selection to another action. */
	let activeId = $state<string | null>(null);

	const results = $derived(control.searching ? search(buildEntries(services, hosts), query) : []);
	const active = $derived(results.find((entry) => entry.id === activeId) ?? null);

	$effect(() => {
		if (control.searching) dialog?.showModal();
		else dialog?.close();
	});

	function select(value: string) {
		query = value;
		activeId = search(buildEntries(services, hosts), value)[0]?.id ?? null;
	}
	function close() {
		control.searching = false;
		query = '';
		activeId = null;
	}
	const pages = {
		start: resolve('/(app)'),
		updates: resolve('/(app)/updates'),
		zeitplaene: resolve('/(app)/zeitplaene'),
		backups: resolve('/(app)/backups'),
		aufgaben: resolve('/(app)/aufgaben'),
		speicher: resolve('/(app)/speicher'),
		netzwerk: resolve('/(app)/netzwerk'),
		einstellungen: resolve('/(app)/einstellungen'),
		konto: resolve('/(app)/konto'),
		bericht: resolve('/(app)/bericht')
	};
	function choose(entry: SearchEntry) {
		close();
		if (entry.kind === 'action') control.run(entry, entry.action);
		else if (entry.kind === 'link') window.open(entry.url, '_blank', 'noopener,noreferrer');
		else if (entry.kind === 'service') void goto(resolve('/(app)/dienst/[vmid=vmid]', { vmid: String(entry.vmid) }));
		else if (entry.kind === 'update') void goto(resolve('/(app)/dienst/[vmid=vmid]#update', { vmid: String(entry.vmid) }));
		else if (entry.kind === 'host') void goto(resolve('/(app)/host/[node=node]', { node: entry.name }));
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above
		else void goto(pages[entry.path]);
	}
	function keys(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			if (active) choose(active);
			return;
		}
		const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (!step || results.length === 0) return;
		event.preventDefault();
		const index = results.findIndex((entry) => entry.id === activeId);
		const next = results[(Math.max(index, step > 0 ? -1 : 0) + step + results.length) % results.length];
		activeId = next?.id ?? null;
		document.getElementById(`search-${activeId}`)?.scrollIntoView({ block: 'nearest' });
	}
	function shortcut(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			if (control.searching) close();
			else if (!control.confirming) control.searching = true;
		}
	}
</script>

<svelte:window onkeydown={shortcut} />

<dialog
	bind:this={dialog}
	class="floating mx-auto mt-[max(1rem,env(safe-area-inset-top))] w-[calc(100%-2rem)] max-w-xl overflow-hidden sm:mt-[14vh]"
	aria-label={text.title}
	onclose={close}
	onclick={(event) => event.target === dialog && close()}
>
	<div class="flex items-center gap-3 border-b border-line px-4">
		<Search size={20} class="shrink-0 text-soft" aria-hidden="true" />
		<!-- svelte-ignore a11y_autofocus -->
		<input
			class="min-h-14 w-full bg-transparent text-lg outline-none"
			type="text"
			role="combobox"
			aria-expanded="true"
			aria-controls="search-results"
			aria-activedescendant={active ? `search-${active.id}` : undefined}
			aria-label={text.label}
			placeholder={text.placeholder}
			autocomplete="off"
			autocapitalize="none"
			autocorrect="off"
			spellcheck="false"
			autofocus
			bind:value={() => query, select}
			onkeydown={keys}
		/>
		<button class="btn min-h-9 px-3 text-sm" onclick={close}>{t().general.close}</button>
	</div>
	<ul id="search-results" role="listbox" aria-label={text.results} class="max-h-[min(24rem,50dvh)] overflow-y-auto p-2">
		{#each results as entry (entry.id)}
			<!-- Keys are handled in the input. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li
				id="search-{entry.id}"
				role="option"
				aria-selected={entry.id === activeId}
				class="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 {entry.id === activeId ? 'bg-sunken' : ''}"
				onpointermove={() => (activeId = entry.id)}
				onclick={() => choose(entry)}
			>
				{#if entry.kind === 'action'}<span class="text-soft"><PowerIcon action={entry.action} size={20} /></span>{:else}<ServiceMark icon={entry.icon} logo={entry.logo} size={20} />{/if}
				<span class="min-w-0 flex-1 truncate font-medium">{entry.label}</span>
				<span class="shrink-0 text-sm text-soft">{entry.hint}</span>
				{#if entry.id === activeId}<Enter size={16} class="hidden text-soft sm:block" aria-hidden="true" />{/if}
			</li>
		{/each}
	</ul>
	{#if results.length === 0}<p class="px-5 pb-5 text-soft">{text.nothing}</p>{/if}
</dialog>
