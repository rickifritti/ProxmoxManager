import { loadHome, loadRecentBackups, loadUpdateSnapshots } from '#lib/server/services/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const home = await loadHome();
	return {
		home,
		recent: loadRecentBackups(home.ok ? home.value.services : []),
		updateSnapshots: loadUpdateSnapshots(home.ok ? home.value.services : [])
	};
};
