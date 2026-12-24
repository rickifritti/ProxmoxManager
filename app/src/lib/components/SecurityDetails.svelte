<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Flame from '@lucide/svelte/icons/flame';
	import { resolve } from '$app/paths';
	import { closedHoles, packageCount, scoreText, securityText, severity } from '#lib/security.ts';
	import type { ClosedHole, PackageChange, SecurityInfo } from '#lib/types.ts';

	let { info, title, host = false }: { info: SecurityInfo; title: string; /** The packages of a Proxmox host, not of a container */ host?: boolean } = $props();

	/** More than this per package is folded away. */
	const FIRST = 5;
	const looks = { bad: 'bg-bad-bg text-bad', warn: 'bg-warn-bg text-warn', low: 'bg-sunken text-ink', unknown: 'text-soft' };

	const ready = $derived(info.state === 'ready' ? info : null);
	const exploited = $derived(ready ? closedHoles(ready).filter((hole) => hole.exploited).length : 0);
	const withHoles = $derived(ready?.changes.filter((change) => change.holes && change.holes.length > 0) ?? []);
	const unknown = $derived(ready?.changes.filter((change) => change.holes === null) ?? []);
	const without = $derived(ready?.changes.filter((change) => change.holes?.length === 0 && !change.kernel) ?? []);
	const kernel = $derived(ready?.changes.filter((change) => change.kernel) ?? []);
</script>

<div class="pl-9 text-sm">
	{#if info.state === 'checking'}
		<p class="pb-2 text-soft">Lücken werden nachgeschlagen …</p>
	{:else if info.state === 'outdated'}
		<p class="pb-2 text-soft">Für die Lücken ist der Update-Helfer zu alt. <a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen/update-helfer')}>Update-Helfer aktualisieren</a></p>
	{:else if info.state === 'failed'}
		<p class="pb-2 text-soft">Unbekannt, welche Lücken das schließt.</p>
	{:else}
		<details class="group">
			<summary class="flex min-h-11 list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden" aria-label="{title}: Pakete und Lücken">
				<span class="flex flex-wrap items-center gap-x-3 gap-y-1">
					<span class="font-medium">{securityText(info)}</span>
					{#if exploited > 0}{@render danger(exploited === 1 ? '1 wird schon ausgenutzt' : `${exploited} werden schon ausgenutzt`)}{/if}
				</span>
				<ChevronDown size={18} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<div class="grid gap-4 pt-1 pb-3">
				{#if info.offline}<p class="text-soft">Nicht alles ließ sich abfragen. Die App versucht es später noch einmal.</p>{/if}
				{#if !info.exploitedKnown}<p class="text-soft">Unbekannt, ob Lücken schon ausgenutzt werden.</p>{/if}
				{#each withHoles as change (change.title + change.to)}
					<div>
						{@render head(change)}
						{@render list(change.holes!.slice(0, FIRST))}
						{#if change.holes!.length > FIRST}
							<details>
								<summary class="flex min-h-11 w-fit list-none items-center text-soft underline decoration-line underline-offset-4 [&::-webkit-details-marker]:hidden">{change.holes!.length - FIRST} weitere bei {change.title}</summary>
								{@render list(change.holes!.slice(FIRST))}
							</details>
						{/if}
					</div>
				{/each}
				{#if unknown.length + without.length > 0}
					<div>
						{#if unknown.length > 0}
							{#if host}<p class="text-soft">Für Pakete von Proxmox, auch für den Kernel, gibt es hier keine Daten. Aktualisiere sie trotzdem.</p>{/if}
							{@render others('Unbekannt', unknown)}
						{/if}
						{#if without.length > 0}{@render others('Ohne bekannte Lücken', without)}{/if}
					</div>
				{/if}
				{#if kernel.length > 0}<p class="text-soft wrap-anywhere">Zählt hier nicht: {kernel.map((change) => change.title).join(', ')}. {host ? 'Der Host nutzt den Kernel von Proxmox.' : 'Container nutzen den Kernel vom Host.'}</p>{/if}
				{#if info.missing > 0}<p class="text-soft">{info.missing} weitere Pakete sind hier nicht aufgeführt.</p>{/if}
			</div>
		</details>
	{/if}
</div>

{#snippet danger(text: string)}
	<span class="inline-flex items-center gap-1 rounded-full bg-bad-bg px-2.5 py-0.5 font-medium text-bad"><Flame size={14} aria-hidden="true" />{text}</span>
{/snippet}

{#snippet head(change: PackageChange)}
	<p class="wrap-anywhere">
		<span class="font-medium">{change.title}</span>
		<span class="text-soft">{change.from === null ? `neu, ${change.to}` : `${change.from} → ${change.to}`}</span>
	</p>
	{#if change.packages.length > 1}<p class="text-soft wrap-anywhere">Pakete: {change.packages.join(', ')}</p>{/if}
	{#if change.foreign}<p class="text-soft">Kommt nicht von Debian oder Ubuntu</p>{/if}
{/snippet}

{#snippet list(holes: ClosedHole[])}
	<ul class="mt-1">
		{#each holes as hole (hole.id)}
			{const { label, level } = $derived(severity(hole.score))}
			<li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-0.5">
				<!-- eslint-disable svelte/no-navigation-without-resolve -- external address -->
				<a class="inline-flex min-h-9 w-36 items-center gap-1 tabular-nums underline decoration-line underline-offset-4 hover:decoration-soft" href={hole.url} target="_blank" rel="noopener noreferrer">{hole.id}<ExternalLink size={13} class="shrink-0 text-soft" aria-hidden="true" /></a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
				<span class="rounded-full {level === 'unknown' ? '' : 'px-2.5'} py-0.5 font-medium tabular-nums {looks[level]}">{hole.score === null ? '' : `${scoreText(hole.score)} `}{label}</span>
				{#if hole.exploited}{@render danger('Wird schon ausgenutzt')}{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet others(name: string, changes: PackageChange[])}
	<details class="group/others">
		<summary class="flex min-h-11 w-fit list-none items-center gap-1 text-soft [&::-webkit-details-marker]:hidden">
			{name} ({packageCount(changes)})<ChevronDown size={16} class="transition-transform group-open/others:rotate-180" aria-hidden="true" />
		</summary>
		<ul class="grid gap-2 pt-1 pb-2">
			{#each changes as change (change.title + change.to)}<li>{@render head(change)}</li>{/each}
		</ul>
	</details>
{/snippet}
