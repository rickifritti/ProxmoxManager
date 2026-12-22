import { redirect } from '@sveltejs/kit';
import { deleteSession } from '#lib/server/auth/sessions.ts';
import { clearSessionCookie, sessionCookieName } from '#lib/server/cookies.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ cookies }) => {
	const token = cookies.get(sessionCookieName());
	if (token) deleteSession(getDb(), token);
	clearSessionCookie(cookies);
	redirect(303, '/login');
};
