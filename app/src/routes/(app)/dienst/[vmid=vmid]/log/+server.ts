import { readContainerLog } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const log = await readContainerLog(Number(params.vmid));
	return Response.json(log, { status: log.ok ? 200 : 503 });
};
