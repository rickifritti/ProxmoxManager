import { t } from '#lib/i18n/index.ts';
import { ranges } from '#lib/ranges.ts';
import { isExpert, refuse, showJob, showSecurity } from '#lib/server/api.ts';
import { describeUpdate, loadAppSecurity, loadDetails, loadHome, loadOwnSecurity, loadSecurity } from '#lib/server/services/index.ts';
import { byHandOf, noOsReason, noUpdateReason } from '#lib/updates.ts';
import type { RequestHandler } from './$types';

/** `?expert=1` adds the holes that the updates close. `security` is missing without it. */
export const GET: RequestHandler = async ({ params, url }) => {
	const vmid = Number(params.vmid);
	const range = ranges.find(({ id }) => id === url.searchParams.get('range'))?.id ?? 'day';
	const home = await loadHome();
	if (!home.ok) return Response.json(home);
	const service = home.value.services.find((entry) => entry.vmid === vmid);
	if (!service) return refuse(404, t().service.gone);
	const details = await loadDetails(service, range);
	const update = await describeUpdate(service, details, home.value.overview.storages);
	return Response.json({
		ok: true,
		value: {
			service,
			range,
			items: home.value.items.filter(({ target }) => target.kind === 'service' && target.vmid === vmid),
			nodeOnline: home.value.overview.nodes.some((node) => node.name === service.node && node.online),
			details,
			backup: home.value.backups[vmid]!,
			update: update && { ...update, jobs: update.jobs.map(showJob) },
			/** Why it cannot be updated. null if it can. */
			noUpdate: { app: service.update?.state === 'unknown' && byHandOf(service.update) ? service.update.reason : noUpdateReason(service), os: noOsReason(service) },
			...(isExpert(url) && {
				security: {
					app: showSecurity(loadAppSecurity([service])[vmid]),
					os: showSecurity(service.isOwn ? loadOwnSecurity(home.value.ownSystem) : loadSecurity([service])[vmid])
				}
			})
		}
	});
};
