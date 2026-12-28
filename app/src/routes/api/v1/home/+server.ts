import { isBulkActive, listOperations, loadHome, loadSelfUpdate } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
	const home = await loadHome();
	const self = loadSelfUpdate();
	return Response.json({
		home,
		userName: locals.session!.userName,
		operations: listOperations(),
		bulkActive: isBulkActive(),
		version: self?.version ?? null,
		newVersion: self && !self.later ? (self.newer[0]?.version ?? null) : null
	});
};
