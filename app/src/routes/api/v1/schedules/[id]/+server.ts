import { change, readBody, refuse, toSchedule } from '#lib/server/api.ts';
import { removeSchedule, saveSchedule } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request }) => {
	const parsed = toSchedule(await readBody(request));
	return parsed.ok ? change(() => saveSchedule(params.id, parsed.value)) : refuse(400, parsed.message);
};

export const DELETE: RequestHandler = ({ params }) => change(() => removeSchedule(params.id));
