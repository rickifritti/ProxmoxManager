import { isPowerAction } from '#lib/power.ts';
import { toProblem } from '#lib/server/proxmox/source.ts';
import { dismissOperation, runPower } from '#lib/server/services/index.ts';
import { parseVmid } from '#lib/server/services/input.ts';
import { Refused } from '#lib/server/services/power.ts';
import type { RequestHandler } from './$types';

const refuse = (status: number, message: string) => Response.json({ message }, { status });

/** Starts a power action, or removes the message about a finished one. */
export const POST: RequestHandler = async ({ request }) => {
	const form = await request.formData();
	const dismiss = form.get('dismiss');
	if (typeof dismiss === 'string') {
		dismissOperation(dismiss);
		return Response.json({});
	}
	const vmid = parseVmid(String(form.get('vmid') ?? ''));
	const action = form.get('action');
	if (!vmid || !isPowerAction(action)) return refuse(400, 'Diese Aktion gibt es nicht.');
	if (action === 'stop' && form.get('confirmed') !== '1') {
		return refuse(400, 'Hartes Stoppen braucht eine Bestätigung.');
	}
	try {
		await runPower(vmid, action);
		return Response.json({});
	} catch (error) {
		if (error instanceof Refused) return refuse(409, error.message);
		return refuse(503, `${toProblem(error).title}. Es ist nichts passiert.`);
	}
};
