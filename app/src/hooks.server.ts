import { redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { building, dev } from '$app/env';
import { pickLanguage, t, type Language } from '#lib/i18n/index.ts';
import { API_PREFIX, bearerToken, isPublic, refuse } from '#lib/server/api.ts';
import { csrfMatches, endedUnused, findSession, touchSession, useSession } from '#lib/server/auth/sessions.ts';
import { getConfig } from '#lib/server/config.ts';
import { sessionCookieName } from '#lib/server/cookies.ts';
import { getDb } from '#lib/server/db/index.ts';
import { setupDemo } from '#lib/server/demo-setup.ts';
import { withLanguage } from '#lib/server/language.ts';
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

const isForm = (request: Request): boolean => /^(multipart\/form-data|application\/x-www-form-urlencoded)/i.test(request.headers.get('content-type') ?? '');

/** Why the content of a request cannot be used. null if it can. SvelteKit stops reading at 512 KB. */
async function unreadable(read: () => Promise<unknown>): Promise<{ status: 400 | 413; message: string } | null> {
	try {
		await read();
		return null;
	} catch (error) {
		const { failure } = t().general;
		const isTooLarge = typeof error === 'object' && error !== null && 'status' in error && error.status === 413;
		return isTooLarge ? { status: 413, message: failure.tooLarge } : { status: 400, message: failure.badRequest };
	}
}

/** For example false for /%ff. Nobody gets such an address by clicking. */
function isReadable(path: string): boolean {
	try {
		decodeURI(path);
		return true;
	} catch {
		return false;
	}
}

/** Every change needs the token of the session, in addition to SvelteKit's origin check. */
async function hasCsrfToken(request: Request, expected: string): Promise<boolean> {
	if (!isForm(request)) return false;
	const form = await request.clone().formData();
	return csrfMatches(expected, form.get('csrf'));
}

export const handle: Handle = (input) => {
	const { cookies, request } = input.event;
	const language = pickLanguage(cookies.get('language'), request.headers.get('accept-language'));
	// The route too, because an address such as /%61pi/ leads there as well.
	const isApi = [input.event.url.pathname, input.event.route.id].some((path) => path?.startsWith(API_PREFIX));
	if (!isReadable(input.event.url.pathname)) {
		return withLanguage(language, () => {
			const response = isApi ? refuse(400, t().general.failure.badRequest) : new Response(t().general.failure.badRequest, { status: 400 });
			response.headers.set('cache-control', 'no-store');
			response.headers.set('x-content-type-options', 'nosniff');
			return response;
		});
	}
	return withLanguage(language, () => (isApi ? answerApi(input) : answer(input, language)));
};

/** For apps. The session comes from the header and never from a cookie, see api.ts. */
async function answerApi({ event, resolve }: Parameters<Handle>[0]): Promise<Response> {
	const { request } = event;
	const token = bearerToken(request);
	event.locals.session = token ? findSession(getDb(), token) : null;
	const changes = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
	const respond = async () => {
		if (!event.locals.session && !isPublic(event.route.id)) {
			const unused = token !== null && endedUnused(getDb(), token);
			return refuse(401, unused ? t().login.unused : t().login.again, unused ? 'unused' : 'signed-out');
		}
		// Otherwise SvelteKit answers with a page.
		if (event.route.id === null) return refuse(404, t().general.failure.noAddress);
		if (changes && !/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return refuse(415, t().general.failure.badRequest);
		if (changes) {
			const problem = await unreadable(() => request.clone().arrayBuffer());
			if (problem) return refuse(problem.status, problem.message);
		}
		if (token && event.locals.session) {
			touchSession(getDb(), token, { address: event.getClientAddress(), userAgent: request.headers.get('user-agent') ?? '' });
			// The app refreshes itself with GET, so only a change counts as use, like on the pages.
			if (changes) useSession(getDb(), token);
		}
		return resolve(event);
	};
	const response = await respond();
	response.headers.set('cache-control', 'no-store');
	response.headers.set('x-content-type-options', 'nosniff');
	return response;
}

async function answer({ event, resolve }: Parameters<Handle>[0], language: Language): Promise<Response> {
	const token = event.cookies.get(sessionCookieName());
	event.locals.session = token ? findSession(getDb(), token) : null;
	if (token && event.locals.session) {
		touchSession(getDb(), token, { address: event.getClientAddress(), userAgent: event.request.headers.get('user-agent') ?? '' });
	}

	const isLogin = event.route.id === '/login';
	const changes = !['GET', 'HEAD', 'OPTIONS'].includes(event.request.method);

	if (!event.locals.session && !isLogin) redirect(303, '/login');
	if (changes && isForm(event.request)) {
		const problem = await unreadable(() => event.request.clone().formData());
		if (problem) return new Response(problem.message, { status: problem.status });
	}
	if (changes && event.locals.session && !isLogin) {
		if (!(await hasCsrfToken(event.request, event.locals.session.csrfToken))) {
			return new Response(t().general.failure.badRequest, {
				status: 403
			});
		}
	}
	// Someone opens or changes something. A page that refreshes itself does neither, see watchUse() for the rest.
	if (token && event.locals.session && (changes || event.request.headers.get('sec-fetch-dest') === 'document')) useSession(getDb(), token);

	const theme = toTheme(event.cookies.get('theme'));
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', theme).replace('%lang%', language)
	});
	response.headers.set('cache-control', 'no-store');
	// Not no-referrer: browsers would then send "Origin: null" and fail the origin check.
	response.headers.set('referrer-policy', 'same-origin');
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	return response;
}

export const handleError: HandleServerError = ({ error, kind }) => {
	if (kind === 'app' || kind === 'framework') return;
	console.error(error);
	return { message: t().general.failure.inApp };
};
