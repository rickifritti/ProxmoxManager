import { error, fail } from '@sveltejs/kit';
import { t } from '#lib/i18n/index.ts';
import { getDb } from '#lib/server/db/index.ts';
import { getAllServiceSettings, saveServiceSettings, setBackupChoice } from '#lib/server/db/settings.ts';
import {
	describeUpdate,
	loadDetails,
	loadHome,
	loadTaskResults,
	markJobSeen,
	startRollback,
	startUpdate
} from '#lib/server/services/index.ts';
import { parseBackup, parseChoice, parseServiceSettings } from '#lib/server/services/input.ts';
import { guessApp } from '#lib/server/services/known-apps.ts';
import { Refused } from '#lib/server/services/power.ts';
import { readRange } from '#lib/ranges.ts';
import type { Actions, PageServerLoad } from './$types';

/** Turns a refusal into a message next to the button. */
async function answer(work: () => Promise<void>) {
	try {
		await work();
		return { started: true };
	} catch (error) {
		if (error instanceof Refused) return fail(409, { updateMessage: error.message });
		throw error;
	}
}

export const load: PageServerLoad = async ({ params, url }) => {
	const vmid = Number(params.vmid);
	const range = readRange(url);

	const home = await loadHome();
	if (!home.ok) return { found: false as const, problem: home.problem };
	const service = home.value.services.find((entry) => entry.vmid === vmid);
	if (!service) error(404, t().service.gone);
	const details = await loadDetails(service, range);
	const tasks = home.value.tasks.filter((task) => task.vmid === vmid).slice(0, 5);
	return {
		found: true as const,
		service,
		/** What is shown as long as no other icon is chosen */
		guess: service.isOwn ? { icon: 'box', logo: 'proxmoxmanager' as const } : guessApp(service.name, service.type),
		range,
		items: home.value.items.filter(
			// Backups have their own section on this page.
			({ id, target }) => target.kind === 'service' && target.vmid === vmid && !id.startsWith('backup-')
		),
		nodeOnline: home.value.overview.nodes.some((n) => n.name === service.node && n.online),
		tasks,
		taskResults: loadTaskResults(tasks),
		details,
		backup: home.value.backups[vmid]!,
		update: await describeUpdate(service, details, home.value.overview.storages),
		ownSystem: service.isOwn ? home.value.ownSystem : null,
		settings: getAllServiceSettings(getDb()).get(vmid) ?? null
	};
};

export const actions: Actions = {
	update: async ({ request, params }) => {
		const parsed = parseBackup(await request.formData());
		if (!parsed.ok) return fail(400, { updateMessage: parsed.message });
		return answer(() => startUpdate(Number(params.vmid), parsed.value.kind, parsed.value.choice, parsed.value.remember));
	},
	/** Saves the choice for this service without starting an update */
	remember: async ({ request, params }) => {
		const parsed = parseChoice(await request.formData());
		if (!parsed.ok) return fail(400, { updateMessage: parsed.message });
		const vmid = Number(params.vmid);
		const home = await loadHome();
		if (!home.ok) return fail(503, { updateMessage: t().services.refused.notSaved(home.problem.title) });
		if (!home.value.services.some((service) => service.vmid === vmid && (service.update || service.os))) {
			return fail(404, { updateMessage: t().services.refused.noService });
		}
		setBackupChoice(getDb(), vmid, parsed.value);
		return { remembered: true };
	},
	rollback: async ({ request, params }) => {
		const form = await request.formData();
		if (form.get('confirmed') !== '1') return fail(400, { updateMessage: t().updates.refused.confirmRollback });
		return answer(() => startRollback(Number(params.vmid), String(form.get('job') ?? '')));
	},
	seen: async ({ request, params }) => {
		const form = await request.formData();
		return answer(() => markJobSeen(Number(params.vmid), String(form.get('job') ?? '')));
	},
	settings: async ({ request, params }) => {
		const vmid = Number(params.vmid);
		const parsed = parseServiceSettings(await request.formData());
		if (!parsed.ok) return fail(400, { message: parsed.message });
		const home = await loadHome();
		if (!home.ok) return fail(503, { message: t().services.refused.notSaved(home.problem.title) });
		if (!home.value.services.some((service) => service.vmid === vmid)) {
			return fail(404, { message: t().services.refused.noService });
		}
		saveServiceSettings(getDb(), vmid, parsed.value);
		return { saved: true };
	}
};
