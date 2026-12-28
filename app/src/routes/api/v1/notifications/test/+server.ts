import { change } from '#lib/server/api.ts';
import { testPhones } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = () => change(testPhones);
