import type { Cookies } from '@sveltejs/kit';
import { PENDING_SECONDS, SESSION_SECONDS } from './auth/sessions.ts';
import { getConfig } from './config.ts';

// Demo mode runs over plain http on localhost, where Safari drops Secure cookies.
// It has neither real data nor a token. Everywhere else Secure is always set.
const secure = () => !getConfig().demo;
const options = () => ({ path: '/', httpOnly: true, secure: secure(), sameSite: 'strict' }) as const;
export const sessionCookieName = () => (secure() ? '__Host-session' : 'demo-session');
/** Between password and code */
export const pendingCookieName = () => (secure() ? '__Host-login' : 'demo-login');

export function setSessionCookie(cookies: Cookies, token: string): void {
	cookies.set(sessionCookieName(), token, { ...options(), maxAge: SESSION_SECONDS });
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(sessionCookieName(), options());
}

export function setPendingCookie(cookies: Cookies, token: string): void {
	cookies.set(pendingCookieName(), token, { ...options(), maxAge: PENDING_SECONDS });
}

export function clearPendingCookie(cookies: Cookies): void {
	cookies.delete(pendingCookieName(), options());
}
