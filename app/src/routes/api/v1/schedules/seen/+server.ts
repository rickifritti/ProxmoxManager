import { change } from '#lib/server/api.ts';
import { markSchedulesSeen } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

/** The user knows about the runs that did not start. */
export const POST: RequestHandler = () => change(markSchedulesSeen);
