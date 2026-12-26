<script lang="ts">
	import { onMount } from 'svelte';
	import { dayMonth, locale } from '#lib/i18n/index.ts';
	import { backupDays, BACKUP_DAYS, type BackupDay } from '#lib/backups.ts';
	import type { Attempt } from '#lib/types.ts';
	import BackupBar from './BackupBar.svelte';

	/** unsure: the logs cannot be read now, so a day without a backup means nothing. */
	let { tries, unsure = false }: { tries: Attempt[]; unsure?: boolean } = $props();

	// The server may be in another time zone, where a backup at night belongs to another day.
	let mounted = $state(false);
	onMount(() => (mounted = true));

	const days = $derived(backupDays(tries));
	const count = (ok: boolean) => days.filter(({ last }) => last?.ok === ok).length;
	const summary = $derived(
		`Letzte ${BACKUP_DAYS} Tage: an ${count(true)} geklappt, an ${count(false)} fehlgeschlagen${unsure ? ', der Rest ist gerade unbekannt' : ''}`
	);
	const date = new Intl.DateTimeFormat(locale(), { weekday: 'short', ...dayMonth() });
	const text = ({ at, last }: BackupDay) =>
		`${date.format(at * 1000)}: ${last === null ? (unsure ? 'gerade unbekannt' : 'kein Backup gefunden') : last.ok ? 'geklappt' : 'fehlgeschlagen'}`;
</script>

{#key mounted}
	<span class="flex w-fit shrink-0" role="img" aria-label={summary}>
		{#each days as day, index (day.at)}
			<!-- Older days are paler, so that the eye goes to the present. -->
			<span class="grid h-6 w-3.5 place-items-center" title={text(day)} style:opacity={day.last?.ok ? 0.5 + (0.5 * (index + 1)) / days.length : 1}>
				<BackupBar ok={day.last?.ok ?? null} />
			</span>
		{/each}
	</span>
{/key}
