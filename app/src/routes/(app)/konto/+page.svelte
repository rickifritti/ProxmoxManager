<script lang="ts">
	import Check from '@lucide/svelte/icons/circle-check';
	import User from '@lucide/svelte/icons/user-round';
	import { fromAction } from 'svelte/attachments';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import FactorDialog from '#lib/components/FactorDialog.svelte';
	import PasswordDialog from '#lib/components/PasswordDialog.svelte';
	import { deviceName } from '#lib/devices.ts';
	import { formatMoment } from '#lib/format.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const text = t().account;
	const { password, factor, devices } = text;
	let changed = $state('');
	let factorDialog = $state<ReturnType<typeof FactorDialog>>();
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>

<div>
	<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>

	<section class="card mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 p-5 sm:p-6" aria-label={text.signedInAs}>
		<span class="grid size-12 shrink-0 place-items-center rounded-full bg-sunken text-accent"><User size={24} aria-hidden="true" /></span>
		<div class="min-w-0 flex-1">
			<p class="text-lg leading-snug font-semibold wrap-anywhere">{data.userName}</p>
			<p class="text-sm text-soft">{data.factor ? text.state.on : text.state.off}</p>
		</div>
		<form method="POST" action={resolve('/(app)/abmelden')}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<button class="btn">{text.signOut}</button>
		</form>
	</section>

	<section class="card mt-4 p-5 sm:p-6" aria-labelledby="factor">
		<h2 id="factor" class="section-title">{factor.title}</h2>
		{#if data.factor}
			<p class="mt-2 flex items-center gap-2 font-medium"><Check size={20} class="shrink-0 text-good" aria-hidden="true" />{factor.since(formatMoment(data.factor.since / 1000))}</p>
			<p class="mt-1 {data.factor.codesLeft === 0 ? 'text-warn' : 'text-soft'}">{data.factor.codesLeft === 0 ? factor.noCodes : factor.codesLeft(data.factor.codesLeft)}</p>
			<div class="mt-4 flex flex-wrap gap-3">
				<button type="button" class="btn max-sm:w-full" onclick={() => factorDialog?.open('renew')}>{factor.renew} …</button>
				<button type="button" class="btn max-sm:w-full" onclick={() => factorDialog?.open('off')}>{factor.off} …</button>
			</div>
		{:else}
			<p class="mt-1 text-soft">{factor.about}</p>
			<p class="mt-2 text-sm text-soft">{factor.apps}</p>
			<button type="button" class="btn btn-main mt-4 max-sm:w-full" onclick={() => factorDialog?.open('setup')}>{factor.setUp} …</button>
		{/if}
	</section>

	<section class="card mt-4 p-5 sm:p-6" aria-labelledby="password">
		<h2 id="password" class="section-title">{password.title}</h2>
		<p class="mt-1 text-soft">{password.about}</p>
		<PasswordDialog csrf={data.csrf} userName={data.userName} min={data.minPassword} onchanged={(message) => (changed = message)} />
		<p class="text-good not-empty:mt-3" role="status">{changed}</p>
	</section>

	<section class="card mt-4 p-5 sm:p-6" aria-labelledby="devices">
		<h2 id="devices" class="section-title">{devices.title}</h2>
		<p class="mt-1 text-soft">{devices.about}</p>
		<ul class="mt-2 divide-y divide-line">
			{#each data.sessions as session (session.id)}
				{const name = $derived(deviceName(session.userAgent) ?? devices.unknown)}
				<li class="flex items-center justify-between gap-4 py-3">
					<div class="min-w-0 wrap-anywhere">
						<p class="font-medium">{name}</p>
						<p class="text-sm text-soft">
							<span class={session.current ? 'text-good' : ''}>{session.current ? devices.current : devices.seen(session.seenAt ? formatMoment(session.seenAt / 1000) : t().general.unknown)}</span>{session.address ? ` · ${session.address}` : ''}
						</p>
						{#if session.createdAt}<p class="text-sm text-soft">{devices.since(formatMoment(session.createdAt / 1000))}</p>{/if}
					</div>
					{#if !session.current}
						<form method="POST" action="?/end" {@attach fromAction(enhance)}>
							<input type="hidden" name="csrf" value={data.csrf} />
							<input type="hidden" name="id" value={session.id} />
							<button class="btn" aria-label={devices.endNamed(name)}>{devices.end}</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
		{#if data.sessions.length > 2}
			<form method="POST" action="?/end" class="mt-3" {@attach fromAction(enhance)}>
				<input type="hidden" name="csrf" value={data.csrf} />
				<button class="btn max-sm:w-full">{devices.endOthers}</button>
			</form>
		{/if}
		<p class="text-good not-empty:mt-2" role="status">{#if form && 'ended' in form && form.ended}{devices.ended(form.ended)}{/if}</p>
	</section>
</div>

<!-- Outside of the sections above: they change as soon as the second factor is on, but the recovery codes have to stay. -->
<FactorDialog bind:this={factorDialog} csrf={data.csrf} userName={data.userName} />
