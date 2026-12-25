import { loadHome, loadTaskResults } from '#lib/server/services/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const home = await loadHome();
	return { home, results: loadTaskResults(home.ok ? home.value.tasks : []) };
};
