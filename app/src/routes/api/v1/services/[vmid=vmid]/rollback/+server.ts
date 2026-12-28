import { t } from '#lib/i18n/index.ts';
import { change, readBody, refuse, textOf } from '#lib/server/api.ts';
import { startRollback } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request }) => {
	const body = await readBody(request);
	if (body.confirmed !== true) return refuse(400, t().updates.refused.confirmRollback);
	return change(() => startRollback(Number(params.vmid), textOf(body, 'job')));
};
