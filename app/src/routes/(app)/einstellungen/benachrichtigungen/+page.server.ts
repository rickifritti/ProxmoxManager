import { fail } from '@sveltejs/kit';
import { forgetPhone, loadNotify, renewTopic, saveAppleKey, saveNotify, switchNotify, testNotify } from '#lib/server/services/index.ts';
import { parseAppleKey, parseNotify } from '#lib/server/services/input.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ notify: loadNotify() });

export const actions: Actions = {
	on: () => switchNotify(true),
	off: () => switchNotify(false),
	renew: () => renewTopic(),
	test: async () => {
		const problem = await testNotify();
		return problem === null ? { sent: true } : fail(502, { testMessage: problem });
	},
	key: async ({ request }) => {
		const parsed = parseAppleKey(await request.formData());
		if (!parsed.ok) return fail(400, { keyMessage: parsed.message });
		saveAppleKey(parsed.value);
	},
	noKey: () => saveAppleKey(null),
	forget: async ({ request }) => forgetPhone(Number((await request.formData()).get('id'))),
	save: async ({ request, url }) => {
		const parsed = parseNotify(await request.formData(), url.origin);
		if (!parsed.ok) return fail(400, { message: parsed.message });
		saveNotify(parsed.value);
		return { saved: true };
	}
};
