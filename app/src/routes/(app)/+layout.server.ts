import { redirect } from '@sveltejs/kit';
import { t, toLanguage } from '#lib/i18n/index.ts';
import { getConfig } from '#lib/server/config.ts';
import { demoScenarios } from '#lib/server/proxmox/demo.ts';
import { getDemoScenario, isBulkActive, listOperations, loadHome, loadSelfUpdate } from '#lib/server/services/index.ts';
import { toTheme } from '#lib/theme.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, cookies, request }) => {
	if (!locals.session) redirect(303, '/login');
	const home = await loadHome();
	return {
		userName: locals.session.userName,
		csrf: locals.session.csrfToken,
		/** The keys have other names there */
		apple: /Mac|iPhone|iPad/.test(request.headers.get('user-agent') ?? ''),
		/** null: follows the browser */
		language: toLanguage(cookies.get('language')),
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
					scenarios: demoScenarios.map((id) => ({ id, label: t().menu.demo.scenarios[id] }))
				}
			: null
	};
};
