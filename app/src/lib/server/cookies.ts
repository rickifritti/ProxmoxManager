import type { Cookies } from '@sveltejs/kit';
import { SESSION_SECONDS } from './auth/sessions.ts';
import { getConfig } from './config.ts';

// Demo mode runs over plain http on localhost, where Safari drops Secure cookies.
// It has neither real data nor a token. Everywhere else Secure is always set.
const secure = () => !getConfig().demo;
export const sessionCookieName = () => (secure() ? '__Host-session' : 'demo-session');

export function setSessionCookie(cookies: Cookies, token: string): void {
	cookies.set(sessionCookieName(), token, {
		path: '/',
		httpOnly: true,
		secure: secure(),
		sameSite: 'strict',
		maxAge: SESSION_SECONDS
	});
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(sessionCookieName(), {
		path: '/',
		httpOnly: true,
		secure: secure(),
		sameSite: 'strict'
	});
}
