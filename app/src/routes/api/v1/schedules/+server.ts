import { change, readBody, refuse, toSchedule } from '#lib/server/api.ts';
import { listScheduleRuns, listSchedules, loadHome, saveSchedule, withoutCheck } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

/** Schedules can be paused even if Proxmox does not answer. `problem` then says why there are no services. */
export const GET: RequestHandler = async () => {
	const home = await loadHome();
	const services = home.ok ? home.value.services : [];
	const unchecked = new Set(withoutCheck(services));
	const runs = listScheduleRuns();
	return Response.json({
		schedules: listSchedules().map((schedule) => ({ ...schedule, runs: (runs[schedule.id] ?? []).toReversed() })),
		services: services
			.filter((service) => service.update || service.os)
			.map(({ vmid, title, icon, logo, update, os }) => ({ vmid, title, icon, logo, app: update?.state ?? null, os: os?.state ?? null, hasCheck: !unchecked.has(vmid) })),
		problem: home.ok ? null : home.problem,
		missed: home.ok && home.value.items.some((item) => item.target.kind === 'schedules')
	});
};

/** Creates one, see toSchedule */
export const POST: RequestHandler = async ({ request }) => {
	const parsed = toSchedule(await readBody(request));
	return parsed.ok ? change(() => saveSchedule(null, parsed.value)) : refuse(400, parsed.message);
};
