import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** The page was here before v0.4.1. Bookmarks and messages that were sent still lead here. */
export const GET: RequestHandler = () => redirect(308, '/zeitplaene');
