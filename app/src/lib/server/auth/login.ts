import { isIPv6 } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { DUMMY_HASH, verifyPassword } from './password.ts';
import { hasSecondFactor, useCode } from './second-factor.ts';
import { createPending, createSession, deletePending, findPending, plainAddress, type Device } from './sessions.ts';

export const MAX_ATTEMPTS = 5;
export const LOCK_MS = 15 * 60 * 1000;

type Refusal =
	| { ok: false; reason: 'wrong' }
	| { ok: false; reason: 'wrong-code' }
	| { ok: false; reason: 'locked'; minutes: number };
/** With `needsCode`, the token is not a session yet. It only belongs to loginWithCode. */
export type LoginResult = { ok: true; needsCode: boolean; token: string } | Refusal;

/** One IPv6 device can use a whole /64, so the limit applies to that prefix. */
export function attemptKey(address: string): string {
	const plain = plainAddress(address).replace(/%.*$/, '');
	if (!isIPv6(plain)) return plain;
	const [head = '', tail] = plain.split('::');
	const left = head ? head.split(':') : [];
	const right = tail ? tail.split(':') : [];
	const zeros = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
	const groups = [...left, ...Array<string>(zeros).fill('0'), ...right];
	return groups
		.slice(0, 4)
		.map((group) => parseInt(group, 16).toString(16))
		.join(':');
}

/**
 * Counts the attempt before the password is checked, so parallel requests cannot slip through.
 * `isLast`: if this one fails, the address is locked.
 */
function registerAttempt(db: DatabaseSync, key: string, now: number): { lockedUntil: number; isLast: boolean } {
	db.prepare('DELETE FROM login_attempts WHERE last_at < ? AND locked_until <= ?').run(
		now - LOCK_MS,
		now
	);
	const row = db.prepare('SELECT count, locked_until FROM login_attempts WHERE key = ?').get(key) as
		| { count: number; locked_until: number }
		| undefined;
	if (row && row.locked_until > now) return { lockedUntil: row.locked_until, isLast: false };

	const expired = row !== undefined && row.locked_until > 0;
	const count = expired ? 1 : (row?.count ?? 0) + 1;
	const isLast = count >= MAX_ATTEMPTS;
	db.prepare(
		`INSERT INTO login_attempts (key, count, last_at, locked_until) VALUES (?, ?, ?, ?)
		 ON CONFLICT (key) DO UPDATE SET count = excluded.count, last_at = excluded.last_at,
		 locked_until = excluded.locked_until`
	).run(key, count, now, isLast ? now + LOCK_MS : 0);
	return { lockedUntil: 0, isLast };
}

const forget = (db: DatabaseSync, key: string) => void db.prepare('DELETE FROM login_attempts WHERE key = ?').run(key);

const locked = (until: number, now: number) => ({ ok: false, reason: 'locked', minutes: Math.ceil((until - now) / 60_000) }) as const;

/**
 * One line in the journal of the container, which adds the time. An unknown name is
 * left out, because people sometimes type their password into that field.
 */
const note = (event: string, name: string | null, address: string) =>
	console.log(`${event}: ${name === null ? 'unknown name' : `name ${JSON.stringify(name)}`}, address ${plainAddress(address)}`);
const noteLock = (name: string | null, address: string) => note(`Locked for ${LOCK_MS / 60_000} minutes`, name, address);

interface Credentials {
	name: string;
	password: string;
	address: string;
}

async function checkPassword(db: DatabaseSync, input: Credentials, now: number, what: string): Promise<{ ok: true; userId: number; wasLast: boolean } | Refusal> {
	const { lockedUntil, isLast } = registerAttempt(db, attemptKey(input.address), now);
	if (lockedUntil > 0) return locked(lockedUntil, now);
	const find = () => db.prepare('SELECT id, password_hash FROM users WHERE name = ?').get(input.name) as { id: number; password_hash: string } | undefined;
	const user = find();
	const valid = await verifyPassword(input.password, user?.password_hash ?? DUMMY_HASH);
	// Checking takes a moment. A password that was changed in the meantime no longer counts.
	if (!user || !valid || find()?.password_hash !== user.password_hash) {
		const name = user ? input.name : null;
		note(`${what} failed`, name, input.address);
		// Said once. Further attempts are not even checked.
		if (isLast) noteLock(name, input.address);
		return { ok: false, reason: 'wrong' };
	}
	return { ok: true, userId: user.id, wasLast: isLast };
}

/** Checks name and password. Failed attempts count for the same lock as at the login. */
export async function confirmPassword(db: DatabaseSync, input: Credentials, now = Date.now()): Promise<{ ok: true; userId: number } | Refusal> {
	const result = await checkPassword(db, input, now, 'Password check');
	if (!result.ok) return result;
	note('Password check successful', input.name, input.address);
	forget(db, attemptKey(input.address));
	return { ok: true, userId: result.userId };
}

/**
 * Wrong codes also count for the user, from whatever address they come. Only someone who
 * knows the password gets here, so nobody else can lock the user out this way.
 */
function checkCode(db: DatabaseSync, input: { userId: number; name: string; code: string; address: string }, now: number, what: string): { ok: true; used: 'phone' | 'recovery' } | Refusal {
	const keys = [attemptKey(input.address), `code of user ${input.userId}`];
	const attempts = keys.map((key) => registerAttempt(db, key, now));
	const until = Math.max(...attempts.map(({ lockedUntil }) => lockedUntil));
	if (until > 0) return locked(until, now);
	const used = useCode(db, input.userId, input.code, now);
	if (!used) {
		note(`${what} failed, wrong code`, input.name, input.address);
		if (attempts.some(({ isLast }) => isLast)) noteLock(input.name, input.address);
		return { ok: false, reason: 'wrong-code' };
	}
	for (const key of keys) forget(db, key);
	if (used === 'recovery') note(`${what} used a recovery code`, input.name, input.address);
	return { ok: true, used };
}

/** For changes to the second factor itself. An open session is not enough there. */
export async function confirmBoth(db: DatabaseSync, input: Credentials & { code: string }, now = Date.now()): Promise<{ ok: true; userId: number } | Refusal> {
	const password = await confirmPassword(db, input, now);
	if (!password.ok) return password;
	const code = checkCode(db, { ...input, userId: password.userId }, now, 'Code check');
	return code.ok ? password : code;
}

export async function login(db: DatabaseSync, input: Credentials & { userAgent?: string }, now = Date.now()): Promise<LoginResult> {
	const result = await checkPassword(db, input, now, 'Login');
	if (!result.ok) return result;
	const key = attemptKey(input.address);
	if (hasSecondFactor(db, result.userId)) {
		// Takes back only this attempt. Otherwise the password would reset the count of wrong codes.
		db.prepare('UPDATE login_attempts SET count = count - 1, locked_until = CASE WHEN ? THEN 0 ELSE locked_until END WHERE key = ?').run(result.wasLast ? 1 : 0, key);
		note('Login waiting for the code', input.name, input.address);
		return { ok: true, needsCode: true, token: createPending(db, result.userId, now) };
	}
	forget(db, key);
	return { ok: true, needsCode: false, token: open(db, result.userId, input, now) };
}

function open(db: DatabaseSync, userId: number, input: { name: string; address: string; userAgent?: string }, now: number): string {
	note('Login successful', input.name, input.address);
	return createSession(db, userId, now, { address: input.address, userAgent: input.userAgent ?? '' });
}

/** The second step. `expired`: the password has to be typed again. */
export function loginWithCode(db: DatabaseSync, input: Device & { pending: string; code: string }, now = Date.now()): { ok: true; token: string } | Refusal | { ok: false; reason: 'expired' } {
	const user = findPending(db, input.pending, now);
	if (!user) return { ok: false, reason: 'expired' };
	const result = checkCode(db, { userId: user.userId, name: user.userName, code: input.code, address: input.address }, now, 'Login');
	if (!result.ok) return result;
	deletePending(db, input.pending);
	return { ok: true, token: open(db, user.userId, { ...input, name: user.userName }, now) };
}
