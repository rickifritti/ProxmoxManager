import { bearerToken, change, readBody, refuse, textOf } from '#lib/server/api.ts';
import { switchPhone } from '#lib/server/services/index.ts';
import { isAppId, isPhoneToken } from '#lib/server/services/phones.ts';
import { t } from '#lib/i18n/index.ts';
import type { RequestHandler } from './$types';

/** { token, appId, name }: this phone wants messages. The token is its address at Apple. */
export const POST: RequestHandler = async ({ request }) => {
	const body = await readBody(request);
	const [token, appId, name] = [textOf(body, 'token').toLowerCase(), textOf(body, 'appId'), textOf(body, 'name').trim().slice(0, 60)];
	if (!isPhoneToken(token) || !isAppId(appId)) return refuse(400, t().notify.phone.refused.phone);
	return change(() => switchPhone(bearerToken(request)!, { token, appId, name: name || 'iPhone' }));
};

export const DELETE: RequestHandler = ({ request }) => change(() => switchPhone(bearerToken(request)!, null));
