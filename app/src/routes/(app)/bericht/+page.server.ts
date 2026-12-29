import { secondFactorState } from '#lib/server/auth/second-factor.ts';
import { getDb } from '#lib/server/db/index.ts';
import { loadAppSecurity, loadHelpers, loadHome, loadHostUpdates, loadOwnSecurity, loadPrivileges, loadSecurity } from '#lib/server/services/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, cookies }) => {
	const expert = cookies.get('expert') === '1';
	const [home, helpers, privileges] = await Promise.all([loadHome(), loadHelpers(), loadPrivileges()]);
	if (!home.ok) return { found: false as const, problem: home.problem };
	const { services, overview, ownSystem, backups, unreadableHosts } = home.value;
	return {
		found: true as const,
		/** Unix time in seconds */
		at: Math.floor(Date.now() / 1000),
		// Off means that nothing is asked about security holes.
		security: expert ? loadSecurity(services) : null,
		appSecurity: expert ? loadAppSecurity(services) : null,
		hostUpdates: loadHostUpdates(overview.nodes, expert),
		own: { os: ownSystem, security: expert ? loadOwnSecurity(ownSystem) : null },
		backups,
		unreadableHosts,
		// Without the addresses
		helpers: helpers.ok ? helpers.value.hosts.map(({ name, state }) => ({ name, state })) : [],
		secondFactor: Boolean(secondFactorState(getDb(), locals.session!.userId)),
		privileges
	};
};
