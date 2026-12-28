import { t } from '#lib/i18n/index.ts';
import { isPowerAction } from '#lib/power.ts';
import { change, readBody, refuse } from '#lib/server/api.ts';
import { runPower } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request }) => {
	const { action, confirmed } = await readBody(request);
	if (!isPowerAction(action)) return refuse(400, t().services.refused.noAction);
	if (action === 'stop' && confirmed !== true) return refuse(400, t().services.refused.confirmStop);
	return change(() => runPower(Number(params.vmid), action));
};
