import { fail, redirect } from '@sveltejs/kit';
import { t } from '#lib/i18n/index.ts';
import { login, loginWithCode } from '#lib/server/auth/login.ts';
import { deletePending, endedUnused, findPending } from '#lib/server/auth/sessions.ts';
import { hasUsers } from '#lib/server/auth/users.ts';
import { getConfig } from '#lib/server/config.ts';
import { clearPendingCookie, pendingCookieName, sessionCookieName, setPendingCookie, setSessionCookie } from '#lib/server/cookies.ts';
import { getDb } from '#lib/server/db/index.ts';
import { DEMO_PASSWORD, DEMO_USER } from '#lib/server/demo-setup.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies }) => {
	if (locals.session) redirect(303, '/');
	const pending = cookies.get(pendingCookieName());
	const session = cookies.get(sessionCookieName());
	return {
		unused: session !== undefined && endedUnused(getDb(), session),
		needsCode: pending !== undefined && findPending(getDb(), pending) !== null,
		demo: getConfig().demo ? { name: DEMO_USER, password: DEMO_PASSWORD } : null,
		needsUser: !hasUsers(getDb())
	};
};

export const actions: Actions = {
	password: async ({ request, cookies, getClientAddress }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		const password = String(form.get('password') ?? '');
		if (!name || !password || name.length > 100 || password.length > 200) {
			return fail(400, { name, message: t().login.missing });
		}
		const userAgent = request.headers.get('user-agent') ?? '';
		const result = await login(getDb(), { name, password, address: getClientAddress(), userAgent });
		if (!result.ok) {
			return result.reason === 'locked'
				? fail(429, { name, message: t().login.locked(result.minutes) })
				: fail(401, { name, message: t().login.wrong });
		}
		if (result.needsCode) {
			setPendingCookie(cookies, result.token);
			redirect(303, '/login');
		}
		setSessionCookie(cookies, result.token);
		redirect(303, '/');
	},
	code: async ({ request, cookies, getClientAddress }) => {
		const code = String((await request.formData()).get('code') ?? '');
		if (!code.trim() || code.length > 40) return fail(400, { message: t().login.code.missing });
		const pending = cookies.get(pendingCookieName()) ?? '';
		const userAgent = request.headers.get('user-agent') ?? '';
		const result = loginWithCode(getDb(), { pending, code, address: getClientAddress(), userAgent });
		if (!result.ok) {
			if (result.reason === 'locked') return fail(429, { message: t().login.locked(result.minutes) });
			if (result.reason !== 'expired') return fail(401, { message: t().login.code.wrong });
			clearPendingCookie(cookies);
			return fail(401, { message: t().login.code.expired });
		}
		clearPendingCookie(cookies);
		setSessionCookie(cookies, result.token);
		redirect(303, '/');
	},
	back: ({ cookies }) => {
		const pending = cookies.get(pendingCookieName());
		if (pending) deletePending(getDb(), pending);
		clearPendingCookie(cookies);
		redirect(303, '/login');
	}
};
