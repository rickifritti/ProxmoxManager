import { change } from '#lib/server/api.ts';
import { dismissOperation } from '#lib/server/services/index.ts';
import type { RequestHandler } from './$types';

/** Removes the message about a power action that is over. */
export const DELETE: RequestHandler = ({ params }) => change(() => dismissOperation(params.id));
