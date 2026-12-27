import { loadHelpers, loadPrivileges } from '#lib/server/services/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [helpers, privileges] = await Promise.all([loadHelpers(), loadPrivileges()]);
	return { helpers, privileges };
};
