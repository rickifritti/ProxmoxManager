import { t } from '#lib/i18n/index.ts';
import { change, readBody, refuse } from '#lib/server/api.ts';
import { getDb } from '#lib/server/db/index.ts';
import { setFavorite } from '#lib/server/db/settings.ts';
import { loadHome } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request }) => {
	const vmid = Number(params.vmid);
	const { favorite } = await readBody(request);
	const home = await loadHome();
	if (!home.ok) return refuse(503, t().services.refused.notSaved(home.problem.title));
	if (!home.value.services.some((service) => service.vmid === vmid)) return refuse(404, t().services.refused.noService);
	return change(() => setFavorite(getDb(), vmid, favorite === true));
};
