import { fail } from '@sveltejs/kit';
import { getConfig } from '#lib/server/config.ts';
import { getDb } from '#lib/server/db/index.ts';
import { getPoolLimit, getSnapshotDays, setPoolLimit, setSnapshotDays } from '#lib/server/db/settings.ts';
import { tidySoon } from '#lib/server/services/index.ts';
import { parsePoolLimit, parseSnapshotDays } from '#lib/server/services/input.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	hasCertificate: getConfig().appCaFile !== null,
	poolLimit: getPoolLimit(getDb()),
	snapshotDays: getSnapshotDays(getDb())
});

export const actions: Actions = {
	poolLimit: async ({ request }) => {
		const parsed = parsePoolLimit(await request.formData());
		if (!parsed.ok) return fail(400, { message: parsed.message });
		setPoolLimit(getDb(), parsed.value);
		return { saved: true };
	},
	snapshotDays: async ({ request }) => {
		const parsed = parseSnapshotDays(await request.formData());
		if (!parsed.ok) return fail(400, { daysMessage: parsed.message });
		setSnapshotDays(getDb(), parsed.value);
		tidySoon();
		return { daysSaved: true };
	}
};
