import { change } from '#lib/server/api.ts';
import { runScheduleNow } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ params }) => change(() => runScheduleNow(params.id));
