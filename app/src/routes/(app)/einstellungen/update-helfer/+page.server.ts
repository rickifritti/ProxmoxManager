import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageServerLoad } from './$types';

/** The name until v1.0.0. That version still leads here right after it has updated itself. */
export const load: PageServerLoad = () => redirect(308, resolve('/(app)/einstellungen/update-agent'));
