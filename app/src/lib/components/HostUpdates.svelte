<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Server from '@lucide/svelte/icons/server';
	import { resolve } from '$app/paths';
	import { formatMoment } from '#lib/format.ts';
	import type { HostOs, HostUpdate } from '#lib/types.ts';
	import { osText } from '#lib/updates.ts';
	import CommandBox from './CommandBox.svelte';
	import SecurityDetails from './SecurityDetails.svelte';

	let { hosts }: { hosts: HostUpdate[] } = $props();

	const needsUser = $derived(hosts.some(({ os, restart }) => os.state === 'available' || restart));

	function text(os: HostOs): string {
		if (os.state === 'available') return osText(os);
		if (os.state === 'current') return `${os.name} · geprüft ${formatMoment(os.checkedAt)}`;
		if (os.state === 'unknown') return os.reason;
		return os.state === 'outdated' ? 'Dafür ist der Update-Helfer zu alt.' : 'Es wird nach Paketen gesucht …';
	}
</script>

<section class="mt-8" aria-labelledby="hosts">
	<h2 id="hosts" class="section-title">Proxmox-Hosts</h2>
	<p class="mt-0.5 mb-3 text-sm text-soft">Hosts aktualisierst du selbst. Die App zeigt nur, was wartet.</p>
	<ul class="card divide-y divide-line">
		{#each hosts as { name, os, restart, security } (name)}
			<li class="px-4 py-2 sm:px-5">
				<div class="flex min-h-14 items-center gap-3">
					<span class="text-soft"><Server size={22} aria-hidden="true" /></span>
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-baseline justify-between gap-x-3">
							<p class="font-medium wrap-anywhere">{name}</p>
							{#if os.state === 'available'}<p class="text-sm font-medium text-notice">Bitte selbst machen</p>
							{:else if restart}<p class="text-sm font-medium text-notice">Neustart offen</p>{/if}
						</div>
						<p class="text-sm text-soft wrap-anywhere">{text(os)}</p>
						{#if os.state === 'available' && os.kernel}<p class="text-sm text-soft">Ein neuer Kernel ist dabei. Danach muss der Host neu starten.</p>{/if}
						{#if restart}<p class="text-sm text-soft">Ein neuer Kernel ist schon installiert. Er läuft erst nach einem Neustart.</p>{/if}
						{#if os.state === 'available' && os.incomplete}<p class="text-sm text-soft">Nicht alle Paketquellen haben geantwortet, vielleicht fehlen Pakete.</p>{/if}
						{#if (os.state === 'available' || os.state === 'unknown') && os.enterprise}
							<p class="text-sm text-soft">Die Enterprise-Quelle braucht ein Abo. Ohne Abo schaltest du sie in Proxmox beim Host unter „Updates“ > „Repositories“ ab und fügst dort „No-Subscription“ hinzu.</p>
						{/if}
						{#if os.state === 'outdated'}<a class="inline-flex min-h-9 items-center text-sm underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/einstellungen/update-helfer')}>Update-Helfer aktualisieren</a>{/if}
					</div>
					{#if os.state === 'current' && !restart}<Check size={18} class="shrink-0 text-good" aria-label="Aktuell" />{/if}
				</div>
				{#if security}<SecurityDetails info={security} title={name} host />{/if}
			</li>
		{/each}
	</ul>
	{#if needsUser}
		<details class="card group mt-2">
			<summary class="flex min-h-14 list-none items-center justify-between gap-3 px-4 sm:px-5 [&::-webkit-details-marker]:hidden">
				<span class="font-medium">So aktualisierst du einen Host</span>
				<ChevronDown size={20} class="shrink-0 text-soft transition-transform group-open:rotate-180" aria-hidden="true" />
			</summary>
			<ol class="grid list-decimal gap-4 border-t border-line py-4 pr-4 pl-9 sm:pr-5 sm:pl-10">
				<li>Prüfe unter <a class="underline decoration-line underline-offset-4 hover:decoration-soft" href={resolve('/(app)/backups')}>Backups</a>, ob alle Dienste gesichert sind. Für den Host selbst gibt es keinen Snapshot.</li>
				<li>
					Klick in Proxmox den Host an, öffne „Shell“ und füge das ein. Es fragt noch einmal nach, bevor es etwas ändert.
					<CommandBox command="apt update && apt full-upgrade" label="Befehl zum Aktualisieren des Hosts" />
				</li>
				<li>Ist ein neuer Kernel dabei, starte den Host danach neu. Alle Dienste auf ihm sind so lange weg.</li>
				<li>Nimm dir erst dann den nächsten Host vor, wenn auf diesem alles wieder läuft.</li>
			</ol>
		</details>
	{/if}
</section>
