import { fail } from '@sveltejs/kit';
import { confirmPassword } from '#lib/server/auth/login.ts';
import { DEMO_HELPER_TOKEN, getConfig } from '#lib/server/config.ts';
import { getDb } from '#lib/server/db/index.ts';
import { loadHelpers } from '#lib/server/services/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ helpers: await loadHelpers() });

export const actions: Actions = {
	/** An open session is not enough here, because the token belongs to a program that runs as root. */
	token: async ({ request, locals, getClientAddress }) => {
		const password = String((await request.formData()).get('password') ?? '');
		if (!locals.session || !password || password.length > 200) return fail(400, { message: 'Gib dein Passwort ein.' });
		const result = await confirmPassword(getDb(), { name: locals.session.userName, password, address: getClientAddress() });
		if (!result.ok) {
			return result.reason === 'locked'
				? fail(429, { message: `Zu viele Fehlversuche. Versuche es in ${result.minutes} Min. wieder.` })
				: fail(401, { message: 'Das Passwort stimmt nicht.' });
		}
		const { demo, helper } = getConfig();
		const token = demo ? DEMO_HELPER_TOKEN : helper?.token;
		if (!token) return fail(409, { message: 'Es ist noch kein Update-Helfer eingetragen.' });
		console.log('Der Token des Update-Helfers wurde in der App angezeigt.');
		return { token };
	}
};
