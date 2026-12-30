import { bearerToken, change, isExpert, readBody, refuse, textOf, toForm } from '#lib/server/api.ts';
import { isPhoneOn, loadNotify, saveNotify } from '#lib/server/services/index.ts';
import { parseNotify } from '#lib/server/services/input.ts';
import { t } from '#lib/i18n/index.ts';
import { needsExpert, notifyKinds } from '#lib/notifications.ts';
import type { RequestHandler } from './$types';

/** `locked`: can only be switched on with the expert view, see isExpert */
export const GET: RequestHandler = ({ request, url }) => {
	const { settings, log, possible } = loadNotify();
	const { kinds, recovered, neutral, quiet } = settings;
	const texts = t().notify;
	return Response.json({
		possible,
		on: isPhoneOn(bearerToken(request)!),
		ntfy: settings.enabled && settings.tested,
		kinds: notifyKinds.map((id) => ({ id, ...texts.kinds[id], on: kinds.includes(id), locked: needsExpert(id) && !isExpert(url) && !kinds.includes(id) })),
		recovered,
		neutral,
		quiet,
		log
	});
};

/** { kinds, recovered, neutral, quiet: { from, to } | null, zone }. The settings of ntfy stay as they are. */
export const POST: RequestHandler = async ({ request, url }) => {
	const body = await readBody(request);
	const quiet = typeof body.quiet === 'object' && body.quiet !== null ? (body.quiet as Record<string, unknown>) : null;
	const { settings } = loadNotify();
	const parsed = parseNotify(
		toForm({
			server: settings.server, language: settings.language, zone: textOf(body, 'zone'), kind: body.kinds,
			recovered: body.recovered, neutral: body.neutral, ...(quiet && { quiet: true, from: quiet.from, to: quiet.to })
		}),
		url.origin
	);
	if (!parsed.ok) return refuse(400, parsed.message);
	return change(() => saveNotify({ ...parsed.value, link: settings.link }, isExpert(url)));
};
