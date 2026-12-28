import type { RequestHandler } from './$types';

/** Sent when someone opens the app. Every change counts as use, see hooks.server.ts. This one changes nothing else. */
export const POST: RequestHandler = () => Response.json({});
