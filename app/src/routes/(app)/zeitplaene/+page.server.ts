import { fail } from '@sveltejs/kit';
import {
	listScheduleRuns,
	listSchedules,
	loadHome,
	markSchedulesSeen,
	removeSchedule,
	runScheduleNow,
	saveSchedule,
	toggleSchedule,
	withoutCheck
} from '#lib/server/services/index.ts';
import { parseSchedule } from '#lib/server/services/input.ts';
import { Refused } from '#lib/server/services/power.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const home = await loadHome();
	return {
		// Schedules can be paused even if Proxmox does not answer.
		schedules: listSchedules(),
		runs: listScheduleRuns(),
		now: Math.floor(Date.now() / 1000),
		updatable: home.ok ? home.value.services.filter((service) => service.update || service.os) : [],
		withoutCheck: home.ok ? withoutCheck(home.value.services) : [],
		problem: home.ok ? null : home.problem,
		missed: home.ok && home.value.items.some((item) => item.target.kind === 'schedules')
	};
};

const idOf = async (request: Request) => String((await request.formData()).get('id') ?? '');

async function answer(work: () => Promise<void>) {
	try {
		await work();
		return { done: true };
	} catch (error) {
		if (error instanceof Refused) return fail(409, { message: error.message });
		throw error;
	}
}

export const actions: Actions = {
	save: async ({ request }) => {
		const form = await request.formData();
		const parsed = parseSchedule(form);
		if (!parsed.ok) return fail(400, { message: parsed.message });
		return answer(() => saveSchedule(String(form.get('id') ?? '') || null, parsed.value));
	},
	toggle: async ({ request }) => {
		const form = await request.formData();
		toggleSchedule(String(form.get('id') ?? ''), form.get('enabled') === '1');
	},
	remove: async ({ request }) => removeSchedule(await idOf(request)),
	run: async ({ request }) => {
		const id = await idOf(request);
		const result = await answer(() => runScheduleNow(id));
		return 'done' in result ? result : fail(409, { ...result.data, id });
	},
	seen: () => markSchedulesSeen()
};
