import { redirect } from '@sveltejs/kit';
import { getConfig } from '#lib/server/config.ts';
import { demoScenarios } from '#lib/server/proxmox/demo.ts';
import { getDemoScenario } from '#lib/server/services/index.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, cookies }) => {
	if (!locals.session) redirect(303, '/login');
	const theme = cookies.get('theme');
	return {
		userName: locals.session.userName,
		csrf: locals.session.csrfToken,
		theme: theme === 'light' || theme === 'dark' ? theme : ('auto' as const),
		tech: cookies.get('tech') === '1',
		demo: getConfig().demo
			? {
					current: getDemoScenario(),
					scenarios: Object.entries(demoScenarios).map(([id, label]) => ({ id, label }))
				}
			: null
	};
};
