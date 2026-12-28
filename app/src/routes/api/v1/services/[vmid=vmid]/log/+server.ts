import { readContainerLog } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => Response.json(await readContainerLog(Number(params.vmid)));
