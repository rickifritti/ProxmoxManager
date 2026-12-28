import { change, readBody, textOf } from '#lib/server/api.ts';
import { markJobSeen } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

/** The user knows about the failed job, so it is no longer reported. */
export const POST: RequestHandler = async ({ params, request }) => {
	const job = textOf(await readBody(request), 'job');
	return change(() => markJobSeen(Number(params.vmid), job));
};
