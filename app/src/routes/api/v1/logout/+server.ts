import { bearerToken } from '#lib/server/api.ts';
import { deleteSession } from '#lib/server/auth/sessions.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ request }) => {
	const token = bearerToken(request);
	if (token) deleteSession(getDb(), token);
	return Response.json({});
};
