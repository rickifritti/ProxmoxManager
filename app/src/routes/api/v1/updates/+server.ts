import { change, isExpert, readBody, refuse, showBulk, showSecurity, toForm } from '#lib/server/api.ts';
import { loadAppSecurity, loadBulk, loadHome, loadHostUpdates, loadOwnSecurity, loadSecurity, startBulk } from '#lib/server/services/index.ts';
import { parseBulk } from '#lib/server/services/input.ts';
import { noOsReason, noUpdateReason } from '#lib/updates.ts';
import type { SecurityInfo } from '#lib/types.ts';
import type { RequestHandler } from './$types';

const showAll = (list: Record<number, SecurityInfo>) => Object.fromEntries(Object.entries(list).map(([vmid, info]) => [vmid, showSecurity(info)]));

/** `?expert=1` adds the holes that the updates close. `security` is missing without it. */
export const GET: RequestHandler = async ({ url }) => {
	const expert = isExpert(url);
	const home = await loadHome();
	if (!home.ok) return Response.json(home);
	const { services, overview, ownSystem } = home.value;
	const { run, choices } = await loadBulk(home.value);
	return Response.json({
		ok: true,
		value: {
			services: services.filter((service) => service.update || service.os),
			excluded: services.flatMap((service) => {
				const [app, os] = [noUpdateReason(service), noOsReason(service)];
				return app || os ? [{ vmid: service.vmid, title: service.title, icon: service.icon, logo: service.logo, app, os }] : [];
			}),
			hosts: loadHostUpdates(overview.nodes, expert).map((host) => ({ ...host, security: showSecurity(host.security, true) })),
			ownSystem,
			...(expert && {
				security: { app: showAll(loadAppSecurity(services)), os: showAll(loadSecurity(services)), own: showSecurity(loadOwnSecurity(ownSystem)) }
			}),
			run: showBulk(run),
			choices
		}
	});
};

/** { kind, onError, picks: [{ vmid, backup }] } */
export const POST: RequestHandler = async ({ request }) => {
	const { picks, ...rest } = await readBody(request);
	const list = (Array.isArray(picks) ? picks : []).filter((pick): pick is Record<string, unknown> => typeof pick === 'object' && pick !== null);
	const form = toForm({ ...rest, vmid: list.map((pick) => pick.vmid), ...Object.fromEntries(list.map((pick) => [`backup-${String(pick.vmid)}`, pick.backup])) });
	const parsed = parseBulk(form);
	return parsed.ok ? change(() => startBulk(parsed.value)) : refuse(400, parsed.message);
};
