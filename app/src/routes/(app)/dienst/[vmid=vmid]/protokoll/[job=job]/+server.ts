import { explainHelperError } from '#lib/server/services/job-text.ts';
import { readJobLog } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

const POLL_MS = 700;
/** Keeps the connection alive and notices when nobody listens any more. */
const HEARTBEAT_MS = 15_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The log of a job, live while it runs. Lost connections continue where they stopped. */
export const GET: RequestHandler = async ({ params, request }) => {
	const last = Number(request.headers.get('last-event-id') ?? 0);
	let from = Number.isSafeInteger(last) && last > 0 ? last : 0;
	const vmid = Number(params.vmid);
	let open = true;

	const stream = new ReadableStream<Uint8Array>({
		async start(controller) {
			const encoder = new TextEncoder();
			const send = (text: string) => {
				if (open) controller.enqueue(encoder.encode(text));
			};
			let lastSent = Date.now();
			let failures = 0;
			while (open) {
				try {
					const chunk = await readJobLog(vmid, params.job, from);
					failures = 0;
					if (chunk?.text) {
						from = chunk.next;
						send(`id: ${from}\ndata: ${JSON.stringify(chunk.text)}\n\n`);
						lastSent = Date.now();
					}
					if (!chunk || (!chunk.running && !chunk.text)) {
						send('event: ende\ndata: ""\n\n');
						break;
					}
				} catch (error) {
					// The update goes on without this connection, so short interruptions are ignored.
					if (++failures > 20) {
						send(`event: ende\ndata: ${JSON.stringify(`${explainHelperError(error).title}.`)}\n\n`);
						break;
					}
				}
				if (Date.now() - lastSent > HEARTBEAT_MS) {
					send(': ok\n\n');
					lastSent = Date.now();
				}
				await sleep(POLL_MS);
			}
			if (open) controller.close();
			open = false;
		},
		cancel() {
			open = false;
		}
	});
	return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
};
