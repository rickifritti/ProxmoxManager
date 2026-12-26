import { fail, redirect } from '@sveltejs/kit';
import { t } from '#lib/i18n/index.ts';
import { login } from '#lib/server/auth/login.ts';
import { hasUsers } from '#lib/server/auth/users.ts';
import { getConfig } from '#lib/server/config.ts';
import { setSessionCookie } from '#lib/server/cookies.ts';
import { getDb } from '#lib/server/db/index.ts';
import { DEMO_PASSWORD, DEMO_USER } from '#lib/server/demo-setup.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.session) redirect(303, '/');
	return {
		demo: getConfig().demo ? { name: DEMO_USER, password: DEMO_PASSWORD } : null,
		needsUser: !hasUsers(getDb())
	};
};

export const actions: Actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		const password = String(form.get('password') ?? '');
		if (!name || !password || name.length > 100 || password.length > 200) {
			return fail(400, { name, message: t().login.missing });
		}
		const result = await login(getDb(), { name, password, address: getClientAddress() });
		if (!result.ok) {
			return result.reason === 'locked'
				? fail(429, {
						name,
						message: t().login.locked(result.minutes)
					})
				: fail(401, { name, message: t().login.wrong });
		}
		setSessionCookie(cookies, result.token);
		redirect(303, '/');
	}
};
