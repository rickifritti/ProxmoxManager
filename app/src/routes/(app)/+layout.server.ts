import { redirect } from '@sveltejs/kit';
import { getConfig } from '#lib/server/config.ts';
import { demoScenarios } from '#lib/server/proxmox/demo.ts';
import { getDemoScenario, isBulkActive, listOperations, loadHome, loadSelfUpdate } from '#lib/server/services/index.ts';
import { toTheme } from '#lib/theme.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	if (!locals.session) redirect(303, '/login');
	const home = await loadHome();
	return {
		userName: locals.session.userName,
		csrf: locals.session.csrfToken,
		theme: toTheme(cookies.get('theme')),
		services: home.ok ? home.value.services : [],
		hosts: home.ok ? home.value.overview.nodes.map((node) => node.name) : [],
		runningTasks: home.ok
			? home.value.tasks.filter((task) => task.state === 'running').length
			: 0,
		operations: listOperations(),
		bulkActive: isBulkActive(),
		selfUpdate: loadSelfUpdate(),
		tech: cookies.get('tech') === '1',
		expert: cookies.get('expert') === '1',
		demo: getConfig().demo
			? {
					current: getDemoScenario(),
					scenarios: Object.entries(demoScenarios).map(([id, label]) => ({ id, label }))
				}
			: null
	};
};
