import { fail, type RequestEvent } from '@sveltejs/kit';
import { encode } from 'uqr';
import { t } from '#lib/i18n/index.ts';
import { confirmBoth, confirmPassword } from '#lib/server/auth/login.ts';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, passwordProblem } from '#lib/server/auth/password-rules.ts';
import { beginSetup, confirmSetup, removeSecondFactor, renewRecoveryCodes, secondFactorState, setupAddress } from '#lib/server/auth/second-factor.ts';
import { createSession, endSessions, listSessions } from '#lib/server/auth/sessions.ts';
import { setPassword } from '#lib/server/auth/users.ts';
import { sessionCookieName, setSessionCookie } from '#lib/server/cookies.ts';
import { getDb } from '#lib/server/db/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, cookies }) => {
	const { userId } = locals.session!;
	return {
		minPassword: MIN_PASSWORD_LENGTH,
		factor: secondFactorState(getDb(), userId),
		sessions: listSessions(getDb(), userId, cookies.get(sessionCookieName()) ?? '')
	};
};

const field = (form: FormData, name: string) => {
	const value = String(form.get(name) ?? '');
	return value.length > MAX_PASSWORD_LENGTH ? '' : value;
};

type Refusal = Exclude<Awaited<ReturnType<typeof confirmBoth>>, { ok: true }>;
function refuse(result: Refusal) {
	if (result.reason === 'locked') return fail(429, { message: t().login.locked(result.minutes) });
	return fail(401, { message: result.reason === 'wrong-code' ? t().login.code.wrong : t().account.wrongPassword });
}

/** An open session is not enough for anything that decides who can sign in. */
async function checkPassword({ locals, getClientAddress }: RequestEvent, form: FormData) {
	const password = field(form, 'current');
	if (!password) return { refused: fail(400, { message: t().account.noPassword }) };
	const { userId, userName: name } = locals.session!;
	const result = await confirmPassword(getDb(), { name, password, address: getClientAddress() });
	return result.ok ? { refused: null, userId, name, password } : { refused: refuse(result) };
}

/** Once the second factor is on, only both together can change it. */
async function checkBoth({ locals, request, getClientAddress }: RequestEvent) {
	const form = await request.formData();
	const { userId, userName: name } = locals.session!;
	const [password, code] = [field(form, 'current'), field(form, 'code')];
	if (!secondFactorState(getDb(), userId)) return fail(409, { message: t().account.factor.notOn });
	if (!password) return fail(400, { message: t().account.noPassword });
	if (!code.trim()) return fail(400, { message: t().login.code.missing });
	const result = await confirmBoth(getDb(), { name, password, code, address: getClientAddress() });
	return result.ok ? null : refuse(result);
}

const log = (event: string, { locals }: RequestEvent) => console.log(`${event}: name ${JSON.stringify(locals.session!.userName)}`);

/** One square per dark point, drawn as a single path */
function drawQr(text: string) {
	const { data, size } = encode(text, { ecc: 'L', border: 0 });
	return { size, path: data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('') };
}

export const actions: Actions = {
	password: async (event) => {
		const form = await event.request.formData();
		const next = field(form, 'next');
		const { rules } = t().login;
		// What can be said without the current password comes first, so that no attempt is lost.
		const problem = passwordProblem(String(form.get('next') ?? ''), event.locals.session!.userName);
		if (problem) return fail(400, { message: rules[problem] });
		if (next !== field(form, 'again')) return fail(400, { message: rules.different });
		const check = await checkPassword(event, form);
		if (check.refused) return check.refused;
		if (next === check.password) return fail(400, { message: t().account.password.same });

		await setPassword(getDb(), check.name, next);
		const device = { address: event.getClientAddress(), userAgent: event.request.headers.get('user-agent') ?? '' };
		setSessionCookie(event.cookies, createSession(getDb(), check.userId, Date.now(), device));
		log('Password changed, other devices signed out', event);
		return { done: t().account.password.done };
	},
	setup: async (event) => {
		const check = await checkPassword(event, await event.request.formData());
		if (check.refused) return check.refused;
		const secret = beginSetup(getDb(), check.userId);
		if (!secret) return fail(409, { message: t().account.factor.setup.already });
		const address = setupAddress(secret, check.name);
		return { setup: { secret, address, qr: drawQr(address) } };
	},
	confirm: async (event) => {
		const text = t().account.factor.setup;
		const code = field(await event.request.formData(), 'code');
		const codes = confirmSetup(getDb(), event.locals.session!.userId, code);
		if (codes === 'wrong') return fail(401, { message: text.wrong });
		if (codes === 'expired') return fail(409, { message: text.expired });
		log('Two-factor sign-in turned on', event);
		return { codes };
	},
	codes: async (event) => {
		const refused = await checkBoth(event);
		if (refused) return refused;
		log('New recovery codes created', event);
		return { codes: renewRecoveryCodes(getDb(), event.locals.session!.userId) };
	},
	off: async (event) => {
		const refused = await checkBoth(event);
		if (refused) return refused;
		removeSecondFactor(getDb(), event.locals.session!.userId);
		log('Two-factor sign-in turned off', event);
		return { off: true };
	},
	/** With an id one device, without it all others. Needs no password: whoever does this wants it quickly. */
	end: async (event) => {
		const id = (await event.request.formData()).get('id');
		const token = event.cookies.get(sessionCookieName()) ?? '';
		const ended = endSessions(getDb(), event.locals.session!.userId, token, typeof id === 'string' ? id : undefined);
		log(`Signed out other devices, ${ended}`, event);
		return { ended };
	}
};
