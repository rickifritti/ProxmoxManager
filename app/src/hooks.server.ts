import { redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { building, dev } from '$app/env';
import { csrfMatches, findSession } from '#lib/server/auth/sessions.ts';
import { getConfig } from '#lib/server/config.ts';
import { sessionCookieName } from '#lib/server/cookies.ts';
import { getDb } from '#lib/server/db/index.ts';
import { setupDemo } from '#lib/server/demo-setup.ts';
import { startBackground } from '#lib/server/services/index.ts';
import { toTheme } from '#lib/theme.ts';

export const init: ServerInit = async () => {
	if (building) return;
	const config = getConfig();
	if (dev && !config.demo) {
		throw new Error('Der Entwicklungsserver läuft nur im Demo-Modus: npm run dev');
	}
	const db = getDb();
	if (config.demo) await setupDemo(db);
	startBackground();
};

/** Every change needs the token of the session, in addition to SvelteKit's origin check. */
async function hasCsrfToken(request: Request, expected: string): Promise<boolean> {
	const type = request.headers.get('content-type') ?? '';
	if (!/^(multipart\/form-data|application\/x-www-form-urlencoded)/i.test(type)) return false;
	const form = await request.clone().formData();
	return csrfMatches(expected, form.get('csrf'));
}

export const handle: Handle = async ({ event, resolve }) => {
	const token = event.cookies.get(sessionCookieName());
	event.locals.session = token ? findSession(getDb(), token) : null;

	const isLogin = event.route.id === '/login';
	const changes = !['GET', 'HEAD', 'OPTIONS'].includes(event.request.method);

	if (!event.locals.session && !isLogin) redirect(303, '/login');
	if (changes && event.locals.session && !isLogin) {
		if (!(await hasCsrfToken(event.request, event.locals.session.csrfToken))) {
			return new Response('Ungültige Anfrage. Lade die Seite neu und versuche es noch einmal.', {
				status: 403
			});
		}
	}

	const theme = toTheme(event.cookies.get('theme'));
	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			html.replace('%theme%', theme)
	});
	response.headers.set('cache-control', 'no-store');
	// Not no-referrer: browsers would then send "Origin: null" and fail the origin check.
	response.headers.set('referrer-policy', 'same-origin');
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	return response;
};

export const handleError: HandleServerError = ({ error, kind }) => {
	if (kind === 'app' || kind === 'framework') return;
	console.error(error);
	return { message: 'In der App ist etwas schiefgegangen.' };
};
