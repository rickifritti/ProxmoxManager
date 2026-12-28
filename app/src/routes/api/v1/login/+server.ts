import { t } from '#lib/i18n/index.ts';
import { readBody, refuse, textOf } from '#lib/server/api.ts';
import { login } from '#lib/server/auth/login.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

/** Answers with a token, or with `needsCode` and one that is only good for the second step. */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const body = await readBody(request);
	const name = textOf(body, 'name').trim();
	const password = textOf(body, 'password');
	if (!name || !password || name.length > 100 || password.length > 200) return refuse(400, t().login.missing);
	const userAgent = request.headers.get('user-agent') ?? '';
	const result = await login(getDb(), { name, password, address: getClientAddress(), userAgent });
	if (!result.ok) return result.reason === 'locked' ? refuse(429, t().login.locked(result.minutes), 'locked') : refuse(401, t().login.wrong, 'wrong');
	return Response.json({ needsCode: result.needsCode, token: result.token });
};
