import { change, readBody, refuse, toForm } from '#lib/server/api.ts';
import { startUpdate } from '#lib/server/services/index.ts';
import { parseBackup } from '#lib/server/services/input.ts';
import type { RequestHandler } from './$types';

/** { kind, backup, remember } */
export const POST: RequestHandler = async ({ params, request }) => {
	const parsed = parseBackup(toForm(await readBody(request)));
	if (!parsed.ok) return refuse(400, parsed.message);
	const { kind, choice, remember } = parsed.value;
	return change(() => startUpdate(Number(params.vmid), kind, choice, remember));
};
