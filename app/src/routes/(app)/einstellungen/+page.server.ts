import { fail } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { getBackupStorage, getPoolLimit, getSnapshotDays, setBackupStorage, setPoolLimit, setSnapshotDays } from '#lib/server/db/settings.ts';
import { loadHome, tidySoon } from '#lib/server/services/index.ts';
import { parsePoolLimit, parseSnapshotDays } from '#lib/server/services/input.ts';
import type { Actions, PageServerLoad } from './$types';

/** Names of all storages that take backups */
async function backupTargets(): Promise<string[]> {
	const home = await loadHome();
	if (!home.ok) return [];
	const targets = home.value.overview.storages.filter((storage) => storage.content.includes('backup'));
	return [...new Set(targets.map((storage) => storage.name))];
}

export const load: PageServerLoad = async () => ({
	poolLimit: getPoolLimit(getDb()),
	backupStorage: getBackupStorage(getDb()),
	snapshotDays: getSnapshotDays(getDb()),
	backupTargets: await backupTargets()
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
	},
	backupStorage: async ({ request }) => {
		const name = (await request.formData()).get('backupStorage');
		if (typeof name !== 'string' || !(await backupTargets()).includes(name)) {
			return fail(400, { storageMessage: 'Diesen Speicher gibt es nicht.' });
		}
		setBackupStorage(getDb(), name);
		return { storageSaved: true };
	}
};
