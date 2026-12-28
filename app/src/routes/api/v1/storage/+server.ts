import { loadForecasts, loadHome } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	const home = await loadHome();
	if (!home.ok) return Response.json(home);
	const { overview, poolLimit } = home.value;
	const { nodes, pools, poolErrors, storages } = overview;
	return Response.json({ ok: true, value: { nodes, pools, poolErrors, storages, poolLimit, forecasts: await loadForecasts(overview) } });
};
