import { error, fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { getAllServiceSettings, saveServiceSettings } from '#lib/server/db/settings.ts';
import { loadDetails, loadHome } from '#lib/server/services/index.ts';
import { parseServiceSettings } from '#lib/server/services/input.ts';
import type { HistoryRange } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';

const ranges: Record<string, HistoryRange> = { stunde: 'hour', tag: 'day', woche: 'week' };

export const load: PageServerLoad = async ({ params, url }) => {
	const vmid = Number(params.vmid);
	const rangeName = url.searchParams.get('zeitraum') ?? 'tag';
	const range = Object.hasOwn(ranges, rangeName) ? ranges[rangeName]! : 'day';

	const home = await loadHome();
	if (!home.ok) return { found: false as const, problem: home.problem };
	const service = home.value.services.find((entry) => entry.vmid === vmid);
	if (!service) error(404, 'Diesen Dienst gibt es nicht (mehr).');
	return {
		found: true as const,
		service,
		range,
		items: home.value.items.filter(
			({ target }) => target.kind === 'service' && target.vmid === vmid
		),
		nodeOnline: home.value.overview.nodes.some((n) => n.name === service.node && n.online),
		tasks: home.value.tasks.filter((task) => task.vmid === vmid).slice(0, 5),
		details: await loadDetails(service, range),
		settings: getAllServiceSettings(getDb()).get(vmid) ?? null
	};
};

export const actions: Actions = {
	settings: async ({ request, params }) => {
		const vmid = Number(params.vmid);
		const parsed = parseServiceSettings(await request.formData());
		if (!parsed.ok) return fail(400, { message: parsed.message });
		const home = await loadHome();
		if (!home.ok) return fail(503, { message: `Nicht gespeichert. ${home.problem.title}.` });
		if (!home.value.services.some((service) => service.vmid === vmid)) {
			return fail(404, { message: 'Diesen Dienst gibt es nicht.' });
		}
		saveServiceSettings(getDb(), vmid, parsed.value);
		return { saved: true };
	}
};
