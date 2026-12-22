import { loadTaskLog } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const log = await loadTaskLog(url.searchParams.get('upid') ?? '');
	if (!log.ok) return Response.json({ message: log.problem.title }, { status: 503 });
	if (!log.value) return Response.json({ message: 'Diese Aufgabe gibt es nicht mehr.' }, { status: 404 });
	return Response.json({ lines: log.value });
};
