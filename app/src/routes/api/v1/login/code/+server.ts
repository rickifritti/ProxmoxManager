import { t } from '#lib/i18n/index.ts';
import { readBody, refuse, textOf } from '#lib/server/api.ts';
import { loginWithCode } from '#lib/server/auth/login.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const body = await readBody(request);
	const code = textOf(body, 'code');
	if (!code.trim() || code.length > 40) return refuse(400, t().login.code.missing);
	const userAgent = request.headers.get('user-agent') ?? '';
	const result = loginWithCode(getDb(), { pending: textOf(body, 'pending'), code, address: getClientAddress(), userAgent });
	if (result.ok) return Response.json({ needsCode: false, token: result.token });
	if (result.reason === 'locked') return refuse(429, t().login.locked(result.minutes), 'locked');
	return result.reason === 'expired' ? refuse(401, t().login.code.expired, 'expired') : refuse(401, t().login.code.wrong, 'wrong-code');
};
