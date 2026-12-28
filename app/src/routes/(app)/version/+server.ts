import { checkSelfUpdate, loadSelfUpdate, postponeSelfUpdate, setSelfUpdateBeta, startSelfUpdate } from '#lib/server/services/index.ts';
import { Refused } from '#lib/server/services/power.ts';
import type { RequestHandler } from './$types';

/** How far the update of the app is. An open page of the old version asks this too, so the answer has to keep its form. */
export const GET: RequestHandler = () => Response.json({ run: loadSelfUpdate()?.run ?? null });

export const POST: RequestHandler = async ({ request }) => {
	const action = (await request.formData()).get('action');
	try {
		if (action === 'check') await checkSelfUpdate();
		else if (action === 'later') postponeSelfUpdate();
		else if (action === 'beta-on') await setSelfUpdateBeta(true);
		else if (action === 'beta-off') await setSelfUpdateBeta(false);
		else if (action === 'start') await startSelfUpdate();
		else return Response.json({ message: 'Diese Aktion gibt es nicht.' }, { status: 400 });
		return Response.json({});
	} catch (error) {
		if (error instanceof Refused) return Response.json({ message: error.message }, { status: 409 });
		throw error;
	}
};
