import { t } from '#lib/i18n/index.ts';
import { refuse } from '#lib/server/api.ts';
import { readJobLog } from '#lib/server/services/index.ts';
import { explainHelperError } from '#lib/server/services/job-text.ts';
import type { RequestHandler } from './$types';

/** The log of a job from a position on. An app asks again with `next` until it is no longer running. */
export const GET: RequestHandler = async ({ params, url }) => {
	const from = Number(url.searchParams.get('from') ?? 0);
	if (!Number.isSafeInteger(from) || from < 0) return refuse(400, t().general.failure.badRequest);
	try {
		const chunk = await readJobLog(Number(params.vmid), params.job, from);
		return Response.json(chunk ?? { text: '', next: from, running: false });
	} catch (error) {
		return refuse(503, `${explainHelperError(error).title}.`);
	}
};
