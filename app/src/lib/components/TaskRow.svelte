<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/circle-x';
	import { resolve } from '$app/paths';
	import { formatShortDate, formatSpan } from '#lib/format.ts';
	import { taskName } from '#lib/tasks.ts';
	import type { Task } from '#lib/types.ts';

	let { task, title = null, tech = false }: { task: Task; title?: string | null; tech?: boolean } = $props();

	const looks = {
		running: { icon: Loader, css: 'animate-spin text-soft', label: 'Läuft' },
		ok: { icon: Check, css: 'text-good', label: 'Fertig' },
		warnings: { icon: Warn, css: 'text-warn', label: 'Fertig mit Hinweisen' },
		failed: { icon: X, css: 'text-bad', label: 'Fehlgeschlagen' }
	};
	const look = $derived(looks[task.state]);
	let log = $state<string | null>(null);

	async function load(event: Event & { currentTarget: HTMLDetailsElement }) {
		if (!event.currentTarget.open) return;
		log = null;
		try {
			const response = await fetch(`${resolve('/(app)/aufgaben/protokoll')}?upid=${encodeURIComponent(task.upid)}`);
			const body = (await response.json()) as { lines?: string[]; message?: string };
			log = body.lines ? body.lines.join('\n') || 'Das Protokoll ist leer.' : (body.message ?? '');
		} catch {
			log = 'Das Protokoll ist gerade nicht abrufbar.';
		}
	}
</script>

<li>
	<details class="group" ontoggle={load}>
		<summary class="flex min-h-16 list-none items-center gap-3 px-4 py-3 hover:bg-sunken/50 sm:px-5 [&::-webkit-details-marker]:hidden">
			<look.icon size={20} class="shrink-0 {look.css}" aria-hidden="true" />
			<span class="min-w-0 flex-1">
				<span class="block truncate font-medium">{taskName(task.type)}{title ? ` · ${title}` : ''}</span>
				<span class="block text-sm text-soft">
					{look.label}{tech ? ` · ${task.node} · ${task.user}` : ` · ${task.node}`}
				</span>
			</span>
			<span class="shrink-0 text-right text-sm text-soft tabular-nums">
				{formatShortDate(task.startedAt)}<br />{task.endedAt === null ? 'läuft noch' : formatSpan(task.endedAt - task.startedAt)}
			</span>
		</summary>
		<div class="px-4 pb-4 sm:px-5">
			<pre class="max-h-72 overflow-auto rounded-xl bg-sunken p-4 text-sm wrap-anywhere whitespace-pre-wrap">{log ?? 'Protokoll wird geladen …'}</pre>
		</div>
	</details>
</li>
