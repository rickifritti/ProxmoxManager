import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { setExpertView } from '#lib/server/db/settings.ts';
import { cancelBulk, dismissBulk, loadBulk, loadHome, loadSecurity, startBulk } from '#lib/server/services/index.ts';
import { noOsReason, noUpdateReason } from '#lib/updates.ts';
import { parseBulk } from '#lib/server/services/input.ts';
import { Refused } from '#lib/server/services/power.ts';
import type { UpdateKind } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const kind: UpdateKind = url.searchParams.get('art') === 'os' ? 'os' : 'app';
	const home = await loadHome();
	if (!home.ok) return { found: false as const, problem: home.problem };
	return {
		found: true as const,
		kind,
		services: home.value.services.filter((service) => service.update || service.os),
		excluded: home.value.services.flatMap((service) => {
			const reason = kind === 'os' ? noOsReason(service) : noUpdateReason(service);
			return reason ? [{ vmid: service.vmid, title: service.title, icon: service.icon, reason }] : [];
		}),
		security: kind === 'os' ? loadSecurity(home.value.services) : null,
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
	expert: async ({ request }) => setExpertView(getDb(), (await request.formData()).get('expert') === 'on'),
	cancel: () => cancelBulk(),
	dismiss: () => dismissBulk()
};
