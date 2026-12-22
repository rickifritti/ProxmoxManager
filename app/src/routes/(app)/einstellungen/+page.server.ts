import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { getPoolLimit, setPoolLimit } from '#lib/server/db/settings.ts';
import { parsePoolLimit } from '#lib/server/services/input.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ poolLimit: getPoolLimit(getDb()) });

export const actions: Actions = {
	poolLimit: async ({ request }) => {
		const parsed = parsePoolLimit(await request.formData());
		if (!parsed.ok) return fail(400, { message: parsed.message });
		setPoolLimit(getDb(), parsed.value);
		return { saved: true };
	}
};
