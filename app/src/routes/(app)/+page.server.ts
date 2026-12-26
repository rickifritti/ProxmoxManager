import { fail } from '@sveltejs/kit';
import { t } from '#lib/i18n/index.ts';
import { getDb } from '#lib/server/db/index.ts';
import { setFavorite } from '#lib/server/db/settings.ts';
import { loadHome } from '#lib/server/services/index.ts';
import { parseVmid } from '#lib/server/services/input.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ home: await loadHome(), loadedAt: Date.now() });

export const actions: Actions = {
	favorite: async ({ request }) => {
		const form = await request.formData();
		const vmid = parseVmid(String(form.get('vmid') ?? ''));
		const home = await loadHome();
		if (!home.ok || !home.value.services.some((service) => service.vmid === vmid) || !vmid) {
			return fail(400, { message: t().services.refused.noService });
		}
		setFavorite(getDb(), vmid, form.get('favorite') === '1');
	}
};
