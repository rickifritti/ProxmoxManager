import { loadHelpers } from '#lib/server/services/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ helpers: await loadHelpers() });
