import { loadHome, loadRecentBackups, loadUpdateSnapshots } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	const home = await loadHome();
	if (!home.ok) return Response.json(home);
	const { services, backups, backupDays, failedJobs, unreadableHosts } = home.value;
	return Response.json({
		ok: true,
		value: { services, backups, backupDays, failedJobs, unreadableHosts, recent: loadRecentBackups(services), updateSnapshots: loadUpdateSnapshots(services) }
	});
};
