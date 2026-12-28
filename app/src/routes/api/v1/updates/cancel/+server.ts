import { change } from '#lib/server/api.ts';
import { cancelBulk } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = () => change(cancelBulk);
