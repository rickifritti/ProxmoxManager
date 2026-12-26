<script lang="ts">
	import { backupReason, backupText } from '#lib/backups.ts';
	import { t } from '#lib/i18n/index.ts';
	import { formatMoment } from '#lib/format.ts';
	import type { BackupInfo, Snapshot } from '#lib/types.ts';
	import StatusPill from './StatusPill.svelte';

	let {
		info,
		snapshot
	}: {
		info: BackupInfo;
		/** The newest one that exists. undefined: unknown */
		snapshot: Snapshot | null | undefined;
	} = $props();

	const text = t().backups.service;
	const failed = $derived(info.last && !info.last.ok ? info.last : null);
	// A failed attempt only matters until a snapshot has worked again.
	const failedSnapshot = $derived(
		info.lastSnapshot && !info.lastSnapshot.ok && info.lastSnapshot.at > (snapshot?.createdAt ?? 0) ? info.lastSnapshot : null
	);
</script>

{#snippet original(message: string)}
	<details class="mt-1 text-sm text-soft">
		<summary class="fold py-1">{t().general.original}</summary>
		<p class="mt-1 rounded-lg bg-sunken p-3 font-mono wrap-anywhere">{message}</p>
	</details>
{/snippet}

<div class="mt-3">
	<StatusPill tone={info.tone} label={info.label} />
	<p class="mt-1 font-medium">{backupText(info)}</p>
	{#if info.running}<p class="text-soft">{text.running}</p>{/if}
	{#if failed}
		<p>{backupReason(failed.error ?? '')}</p>
		<p class="text-soft">
			{info.lastSuccess === null ? text.noneBefore : text.workedBefore(formatMoment(info.lastSuccess))}
		</p>
		{@render original(failed.error ?? '')}
	{/if}
</div>
<div class="mt-3">
	<p>
		{#if snapshot}{text.snapshot(snapshot.createdAt === null ? text.timeUnknown : formatMoment(snapshot.createdAt))}
		{:else if snapshot === null}{text.noSnapshot}
		{:else}{text.snapshotsUnknown}{/if}
	</p>
	{#if failedSnapshot}
		<p>{text.snapshotFailed(formatMoment(failedSnapshot.at), backupReason(failedSnapshot.error ?? ''))}</p>
		{@render original(failedSnapshot.error ?? '')}
	{/if}
</div>
