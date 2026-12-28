import { fail } from '@sveltejs/kit';
import { cancelBulk, dismissBulk, loadAppSecurity, loadBulk, loadHome, loadHostUpdates, loadOwnSecurity, loadSecurity, startBulk } from '#lib/server/services/index.ts';
import { noOsReason, noUpdateReason } from '#lib/updates.ts';
import { parseBulk } from '#lib/server/services/input.ts';
import { Refused } from '#lib/server/services/power.ts';
import type { UpdateKind } from '#lib/types.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, cookies }) => {
	const kind: UpdateKind = url.searchParams.get('art') === 'os' ? 'os' : 'app';
	const expert = cookies.get('expert') === '1';
	const home = await loadHome();
	if (!home.ok) return { found: false as const, problem: home.problem };
	return {
		found: true as const,
		kind,
		services: home.value.services.filter((service) => service.update || service.os),
		excluded: home.value.services.flatMap((service) => {
			// Shown on its own further up
			if (kind === 'os' && service.isOwn && home.value.ownSystem) return [];
			const reason = kind === 'os' ? noOsReason(service) : noUpdateReason(service);
			return reason ? [{ vmid: service.vmid, title: service.title, icon: service.icon, logo: service.logo, reason }] : [];
		}),
		// Off means that nothing is asked about security holes.
		security: expert ? (kind === 'os' ? loadSecurity : loadAppSecurity)(home.value.services) : null,
		hostUpdates: kind === 'os' ? loadHostUpdates(home.value.overview.nodes, expert) : [],
		own:
			kind === 'os'
				? {
						service: home.value.services.find((service) => service.isOwn) ?? null,
						os: home.value.ownSystem,
						security: expert ? loadOwnSecurity(home.value.ownSystem) : null
					}
				: null,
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
