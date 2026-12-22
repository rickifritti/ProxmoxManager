import { loadForecasts, loadHome } from '#lib/server/services/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const home = await loadHome();
	return { home, forecasts: home.ok ? await loadForecasts(home.value.overview) : null };
};
