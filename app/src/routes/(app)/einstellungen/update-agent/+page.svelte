<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Check from '@lucide/svelte/icons/circle-check';
	import Help from '@lucide/svelte/icons/circle-question-mark';
	import Plus from '@lucide/svelte/icons/circle-plus';
	import Update from '@lucide/svelte/icons/circle-arrow-up';
	import Warn from '@lucide/svelte/icons/triangle-alert';
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import CommandBox from '#lib/components/CommandBox.svelte';
	import TokenDialog from '#lib/components/TokenDialog.svelte';
	import ProblemCard from '#lib/components/ProblemCard.svelte';
	import { inputProblem, installWithToken, isIpv4, readVmid, setupSteps, updateCommand, type CommandStep } from '#lib/helper-commands.ts';
	import type { HelperHost } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const text = t().agent;
	const view = $derived(data.helpers.ok ? data.helpers.value : null);
	// The page refreshes on its own. That must not undo what has been typed.
	const known = untrack(() => (data.helpers.ok ? data.helpers.value : null));
	let typedIp = $state<string | null>(known?.appIp ?? null);
	let typedVmid = $state<string | null>(known ? String(known.ownVmid ?? text.noVmid) : null);
	const appIp = $derived((typedIp ?? view?.appIp ?? '').trim());
	const ownVmid = $derived((typedVmid ?? String(view?.ownVmid ?? text.noVmid)).trim());
	/** Addresses typed for hosts whose own is not known, by name */
	const hostIps = $state<Record<string, string>>({});

	const inputOf = (host: HelperHost) => ({
		host: host.name, hostIp: (hostIps[host.name] ?? host.ip ?? '').trim(), appIp, ownVmid: readVmid(ownVmid), version: view?.version ?? null
	});
	/** A host whose helper answers, so it has the right token */
	const tokenFrom = $derived(
		view?.hosts.find((host) => ['current', 'outdated', 'unknown'].includes(host.state) && host.ip && isIpv4(host.ip))?.ip ?? null
	);
	const anyConfigured = $derived(view?.hosts.some((host) => host.configured) ?? false);
	/** Without any helper, one host has to make the token before the others can use it. */
	const first = $derived(view?.hosts.find((host) => host.state === 'missing')?.name);
	const looks = {
		current: { icon: Check, css: 'text-good' },
		outdated: { icon: Update, css: 'text-warn' },
		missing: { icon: Plus, css: 'text-soft' },
		problem: { icon: Warn, css: 'text-warn' },
		offline: { icon: Warn, css: 'text-soft' },
		checking: { icon: Help, css: 'text-soft' },
		unknown: { icon: Help, css: 'text-soft' }
	};
</script>

<svelte:head><title>{text.title} · ProxmoxManager</title></svelte:head>

<div>
	<a href={resolve('/(app)/einstellungen')} class="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-soft hover:bg-sunken">
		<ArrowLeft size={18} aria-hidden="true" />{t().settings.title}
	</a>
	<h1 class="text-3xl font-semibold tracking-tight">{text.title}</h1>
	<p class="mt-1 text-soft">{text.about}</p>

	{#if !data.helpers.ok}
		<div class="card mt-6 p-5"><ProblemCard problem={data.helpers.problem} /></div>
	{:else if view}
		<section class="card mt-6 p-5 sm:p-6" aria-labelledby="own">
			<h2 id="own" class="section-title">ProxmoxManager</h2>
			<p class="mt-1 text-sm text-soft">{text.values}</p>
			<div class="mt-4 grid gap-3 sm:grid-cols-2">
				<label class="grid gap-1.5"><span class="text-soft">{text.ip}</span>
					<input class="field" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="192.168.1.50" value={appIp} oninput={(event) => (typedIp = event.currentTarget.value)} />
				</label>
				<label class="grid gap-1.5"><span class="text-soft">{text.vmid}</span>
					<input class="field" autocomplete="off" spellcheck="false" placeholder="150" value={ownVmid} oninput={(event) => (typedVmid = event.currentTarget.value)} />
				</label>
			</div>
			{#if anyConfigured}<div class="mt-4"><TokenDialog csrf={data.csrf} /></div>{/if}
		</section>

		<ul class="mt-4 grid grid-cols-1 gap-4" aria-label={text.hosts}>
			{#each view.hosts as host (host.name)}
				{const look = $derived(looks[host.state])}
				{const input = $derived(inputOf(host))}
				{const wrong = $derived(inputProblem(input))}
				<li class="card p-5 sm:p-6">
					<div class="flex items-start gap-3">
						<look.icon size={22} class="mt-0.5 shrink-0 {look.css}" aria-hidden="true" />
						<div class="min-w-0">
							<h2 class="text-lg leading-snug font-semibold wrap-anywhere">{host.name}{#if host.ip}<span class="ml-2 text-sm font-normal text-soft">{host.ip}</span>{/if}</h2>
							<p class="text-soft">{text.states[host.state]}</p>
						</div>
					</div>
					{#if host.problem}
						<p class="mt-3"><span class="font-medium">{host.problem.title}.</span> <span class="text-soft">{host.problem.hint}</span></p>
					{/if}

					{#if host.state === 'missing' && !anyConfigured && first && host.name !== first}
						<p class="mt-3 text-soft">{text.firstOther(first)}</p>
					{:else if host.state === 'missing'}
						{@render address(host)}
						{#if wrong}{@render hint(wrong)}
						{:else}
							{@render steps(host, setupSteps(input, tokenFrom, !anyConfigured))}
						{/if}
					{:else if host.state === 'problem'}
						{@render address(host)}
						{#if wrong}{@render hint(wrong)}
						{:else}
							<p class="mt-3 text-soft">{host.rejected ? text.fitToken : text.tryReinstall}</p>
							{@render steps(host, [installWithToken(input, tokenFrom)])}
						{/if}
					{:else if host.state === 'outdated'}
						{@render reinstall(host, wrong)}
					{:else if host.configured}
						<details class="mt-3">
							<summary class="fold py-2.5 text-soft">{text.reinstall}</summary>
							{@render reinstall(host, wrong)}
						</details>
					{/if}
				</li>
			{/each}
		</ul>

		<section class="mt-8 text-sm text-soft">
			<h2 class="font-medium text-ink">{text.good.title}</h2>
			<ul class="mt-1 grid list-disc gap-1 pl-5">
				<li>{text.good.duration}</li>
				<li>{text.good.running}</li>
				<li>{text.good.notices}</li>
			</ul>
		</section>
	{/if}
</div>

{#snippet hint(problem: string)}<p class="mt-4 rounded-xl bg-sunken p-3">{problem}</p>{/snippet}

{#snippet steps(host: HelperHost, list: CommandStep[])}
	<ol class="mt-4 grid grid-cols-1 gap-6">
		{#each list as step, index (step.title)}
			<li>
				<p class="font-medium">{list.length > 1 ? `${index + 1}. ` : ''}{step.title}</p>
				<p class="text-sm text-soft">{step.where === 'host' ? text.inShell(host.name) : text.inConsole}{step.hint ? ` ${step.hint}` : ''}</p>
				<CommandBox command={step.command} label={text.step(host.name, index + 1)} />
				{#if step.other}
					<details class="mt-2">
						<summary class="fold py-2.5 text-sm text-soft">{text.otherWay}</summary>
						<p class="text-sm text-soft">{step.other.hint}</p>
						<CommandBox command={step.other.command} label={text.stepWithToken(host.name, index + 1)} />
					</details>
				{/if}
			</li>
		{/each}
	</ol>
{/snippet}

{#snippet address(host: HelperHost)}
	{#if !host.ip || host.state === 'missing'}
		<label class="mt-4 grid max-w-xs gap-1.5"><span class="text-soft">{text.ipOf(host.name)}</span>
			<input class="field" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="192.168.1.11" value={hostIps[host.name] ?? host.ip ?? ''} oninput={(event) => (hostIps[host.name] = event.currentTarget.value)} />
		</label>
	{/if}
{/snippet}

{#snippet reinstall(host: HelperHost, wrong: string | null)}
	{@render address(host)}
	{#if wrong}{@render hint(wrong)}
	{:else}
		<p class="mt-3 text-sm text-soft">{text.inShellPaste(host.name)}</p>
		<CommandBox command={updateCommand(inputOf(host))} label={text.commandFor(host.name)} />
	{/if}
{/snippet}
