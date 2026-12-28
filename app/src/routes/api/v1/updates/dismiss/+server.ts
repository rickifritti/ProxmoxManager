import { change } from '#lib/server/api.ts';
import { dismissBulk } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = () => change(dismissBulk);
