import { loadHome, loadNetwork } from '#lib/server/services/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const home = await loadHome();
	return home.ok
		? { problem: null, plan: await loadNetwork(home.value) }
		: { problem: home.problem, plan: null };
};
