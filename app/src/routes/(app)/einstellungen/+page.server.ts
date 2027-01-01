import { fail } from '@sveltejs/kit';
import { getConfig } from '#lib/server/config.ts';
import { getDb } from '#lib/server/db/index.ts';
import { getBackupDays, getPoolLimit, getSnapshotDays, setBackupDays, setPoolLimit, setSnapshotDays } from '#lib/server/db/settings.ts';
import { forgetPhone, loadHelpers, loadNotify, saveAppleKey, stopExpertMessages, tidySoon } from '#lib/server/services/index.ts';
import { parseAppleKey, parseDays, parsePoolLimit } from '#lib/server/services/input.ts';
import { needsExpert } from '#lib/notifications.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({
	helpers: await loadHelpers(),
	...(({ settings, active, phones, keyId, relay, possible }) => ({
		notify: { active, unfinished: settings.enabled && !settings.tested && !active, exploited: settings.kinds.some(needsExpert) },
		phoneApp: { phones, keyId, relay, possible }
	}))(loadNotify()),
	hasCertificate: getConfig().appCaFile !== null,
	poolLimit: getPoolLimit(getDb()),
	snapshotDays: getSnapshotDays(getDb()),
	backupDays: getBackupDays(getDb())
});

export const actions: Actions = {
	poolLimit: async ({ request }) => {
		const parsed = parsePoolLimit(await request.formData());
		if (!parsed.ok) return fail(400, { message: parsed.message });
		setPoolLimit(getDb(), parsed.value);
		return { saved: true };
	},
	snapshotDays: async ({ request }) => {
		const parsed = parseDays(await request.formData(), 'snapshotDays');
		if (!parsed.ok) return fail(400, { daysMessage: parsed.message });
		setSnapshotDays(getDb(), parsed.value);
		tidySoon();
		return { daysSaved: true };
	},
	backupDays: async ({ request }) => {
		const parsed = parseDays(await request.formData(), 'backupDays');
		if (!parsed.ok) return fail(400, { backupMessage: parsed.message });
		setBackupDays(getDb(), parsed.value);
		return { backupSaved: true };
	},
	key: async ({ request }) => {
		const parsed = parseAppleKey(await request.formData());
		if (!parsed.ok) return fail(400, { keyMessage: parsed.message });
		saveAppleKey(parsed.value);
	},
	expertOff: () => stopExpertMessages(),
	noKey: () => saveAppleKey(null),
	forget: async ({ request }) => forgetPhone(Number((await request.formData()).get('id')))
};
