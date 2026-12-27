import type { RequestHandler } from './$types';

/** Every change counts as use, see hooks.server.ts. This one changes nothing else. */
export const POST: RequestHandler = () => new Response(null, { status: 204 });
