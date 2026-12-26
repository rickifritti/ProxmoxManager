import { error } from '@sveltejs/kit';
import { loadHome, loadHost } from '#lib/server/services/index.ts';
import { t } from '#lib/i18n/index.ts';
import { readRange } from '#lib/ranges.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const range = readRange(url);
	const home = await loadHome();
	if (!home.ok) return { found: false as const, problem: home.problem };
	const { overview, services, poolLimit } = home.value;
	// Only names from the list reach Proxmox, so the browser cannot make up paths.
	const node = overview.nodes.find((entry) => entry.name === params.node);
	if (!node) error(404, t().host.gone);
	return {
		found: true as const,
		node,
		range,
		poolLimit,
		host: node.online ? await loadHost(node.name, range) : null,
		pools: overview.pools.filter((pool) => pool.node === node.name),
		storages: overview.storages.filter((storage) => storage.node === null || storage.node === node.name),
		guests: services.filter((service) => service.node === node.name)
	};
};
