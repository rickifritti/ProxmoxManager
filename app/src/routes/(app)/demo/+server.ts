import { error, redirect } from '@sveltejs/kit';
import { getConfig } from '#lib/server/config.ts';
import { isDemoScenario } from '#lib/server/proxmox/demo.ts';
import { setDemoScenario } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	if (!getConfig().demo) error(404, 'Nicht gefunden');
	const scenario = (await request.formData()).get('scenario');
	if (!isDemoScenario(scenario)) error(400, 'Diesen Demo-Fall gibt es nicht.');
	setDemoScenario(scenario);
	redirect(303, '/');
};
