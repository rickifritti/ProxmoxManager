import { t } from '#lib/i18n/index.ts';
import { isPowerAction } from '#lib/power.ts';
import { getDb } from '#lib/server/db/index.ts';
import { setQuiet } from '#lib/server/db/settings.ts';
import { toProblem } from '#lib/server/proxmox/source.ts';
import { dismissOperation, loadHome, runPower } from '#lib/server/services/index.ts';
import { parseQuiet, parseVmid } from '#lib/server/services/input.ts';
import { Refused } from '#lib/server/services/power.ts';
import type { RequestHandler } from './$types';

const refuse = (status: number, message: string) => Response.json({ message }, { status });

/** Starts a power action, removes the message about a finished one, or stops reporting what the user wants that way. */
export const POST: RequestHandler = async ({ request }) => {
	const form = await request.formData();
	const dismiss = form.get('dismiss');
	if (typeof dismiss === 'string') {
		dismissOperation(dismiss);
		return Response.json({});
	}
	if (form.has('quiet')) {
		const parsed = parseQuiet(form);
		if (!parsed.ok) return refuse(400, parsed.message);
		const { kind, vmids, on } = parsed.value;
		const home = await loadHome();
		if (!home.ok) return refuse(503, t().services.refused.notSaved(home.problem.title));
		const known = new Set(home.value.services.map((service) => service.vmid));
		if (!vmids.every((entry) => known.has(entry))) return refuse(404, t().services.refused.noService);
		for (const entry of vmids) setQuiet(getDb(), entry, kind, on);
		return Response.json({});
	}
	const vmid = parseVmid(String(form.get('vmid') ?? ''));
	const action = form.get('action');
	if (!vmid || !isPowerAction(action)) return refuse(400, t().services.refused.noAction);
	if (action === 'stop' && form.get('confirmed') !== '1') {
		return refuse(400, t().services.refused.confirmStop);
	}
	try {
		await runPower(vmid, action);
		return Response.json({});
	} catch (error) {
		if (error instanceof Refused) return refuse(409, error.message);
		return refuse(503, t().services.refused.nothingHappened(toProblem(error).title));
	}
};
