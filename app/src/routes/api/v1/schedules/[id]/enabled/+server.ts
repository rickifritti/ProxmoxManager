import { change, readBody } from '#lib/server/api.ts';
import { toggleSchedule } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

/** { enabled } */
export const POST: RequestHandler = async ({ params, request }) => {
	const { enabled } = await readBody(request);
	return change(() => toggleSchedule(params.id, enabled === true));
};
