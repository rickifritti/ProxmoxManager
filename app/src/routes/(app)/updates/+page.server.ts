import { fail } from '@sveltejs/kit';
import { cancelBulk, dismissBulk, listSchedules, loadBulk, loadHome, startBulk } from '#lib/server/services/index.ts';
import { noUpdateReason } from '#lib/updates.ts';
import { parseBulk } from '#lib/server/services/input.ts';
import { Refused } from '#lib/server/services/power.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const home = await loadHome();
	if (!home.ok) return { found: false as const, problem: home.problem };
	return {
		found: true as const,
		schedules: listSchedules(),
		services: home.value.services.filter((service) => service.update),
		excluded: home.value.services.flatMap((service) => {
			const reason = noUpdateReason(service);
			return reason ? [{ vmid: service.vmid, title: service.title, icon: service.icon, reason }] : [];
		}),
		...(await loadBulk(home.value))
	};
};

export const actions: Actions = {
	start: async ({ request }) => {
		const parsed = parseBulk(await request.formData());
		if (!parsed.ok) return fail(400, { message: parsed.message });
		try {
			await startBulk(parsed.value);
			return { started: true };
		} catch (error) {
			if (error instanceof Refused) return fail(409, { message: error.message });
			throw error;
		}
	},
	cancel: () => cancelBulk(),
	dismiss: () => dismissBulk()
};
