<script lang="ts">
	import Bell from '@lucide/svelte/icons/bell';
	import { t } from '#lib/i18n/index.ts';

	/** What arrives on the phone, with the texts of real messages */
	const { messages, notify } = t();
	const examples = [
		{ title: notify.push.fixed.title(messages.down.title('Paperless')), text: notify.push.fixed.text, when: notify.preview.now },
		{ title: messages.down.title('Paperless'), text: messages.down.text, when: notify.preview.minutes(4) },
		{ title: notify.push.newUpdates(3), text: 'Immich, Grafana, Mealie', when: notify.preview.minutes(52) }
	];
</script>

<div class="relative w-full max-w-xs overflow-hidden rounded-[2rem] border border-line bg-page px-3.5 pt-5 pb-6 [mask-image:linear-gradient(black_78%,transparent)]" role="img" aria-label={notify.preview.label}>
	<p class="text-center text-5xl font-semibold tracking-tight text-ink/85">09:41</p>
	<ul class="mt-5 grid gap-2">
		{#each examples as { title, text, when } (title)}
			<li class="flex gap-2.5 rounded-2xl bg-card p-3 text-sm">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg bg-sunken text-soft"><Bell size={18} /></span>
				<span class="min-w-0 flex-1">
					<span class="flex items-baseline justify-between gap-2"><span class="font-semibold">{title}</span><span class="shrink-0 text-xs text-soft">{when}</span></span>
					<span class="block text-soft">{text}</span>
				</span>
			</li>
		{/each}
	</ul>
</div>
