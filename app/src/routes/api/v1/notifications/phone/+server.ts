import { bearerToken, change, readBody, refuse, textOf } from '#lib/server/api.ts';
import { switchPhone } from '#lib/server/services/index.ts';
import { isAppId, isMessageKey, isPhoneToken } from '#lib/server/services/phones.ts';
import { t } from '#lib/i18n/index.ts';
import type { RequestHandler } from './$types';

/** { token, appId, name, key }: this phone wants messages. The token is its address at Apple, the key is for encrypting them. */
export const POST: RequestHandler = async ({ request }) => {
	const body = await readBody(request);
	const [token, appId, name] = [textOf(body, 'token').toLowerCase(), textOf(body, 'appId'), textOf(body, 'name').trim().slice(0, 60)];
	const messageKey = textOf(body, 'key') || null;
	if (!isPhoneToken(token) || !isAppId(appId) || (messageKey !== null && !isMessageKey(messageKey))) return refuse(400, t().notify.phone.refused.phone);
	return change(() => switchPhone(bearerToken(request)!, { token, appId, name: name || 'iPhone', messageKey }));
};

export const DELETE: RequestHandler = ({ request }) => change(() => switchPhone(bearerToken(request)!, null));
