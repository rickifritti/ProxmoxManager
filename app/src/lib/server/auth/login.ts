import { isIPv6 } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { DUMMY_HASH, verifyPassword } from './password.ts';
import { createSession } from './sessions.ts';

export const MAX_ATTEMPTS = 5;
export const LOCK_MS = 15 * 60 * 1000;

type Refusal =
	| { ok: false; reason: 'wrong' }
	| { ok: false; reason: 'locked'; minutes: number };
export type LoginResult = { ok: true; token: string } | Refusal;

/** One IPv6 device can use a whole /64, so the limit applies to that prefix. */
export function attemptKey(address: string): string {
	const plain = address.replace(/^::ffff:(?=\d+\.)/i, '').replace(/%.*$/, '');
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

/** Counts the attempt before the password is checked, so parallel requests cannot slip through. */
function registerAttempt(db: DatabaseSync, key: string, now: number): number {
	db.prepare('DELETE FROM login_attempts WHERE last_at < ? AND locked_until <= ?').run(
		now - LOCK_MS,
		now
	);
	const row = db.prepare('SELECT count, locked_until FROM login_attempts WHERE key = ?').get(key) as
		| { count: number; locked_until: number }
		| undefined;
	if (row && row.locked_until > now) return row.locked_until;

	const expired = row !== undefined && row.locked_until > 0;
	const count = expired ? 1 : (row?.count ?? 0) + 1;
	const lockedUntil = count >= MAX_ATTEMPTS ? now + LOCK_MS : 0;
	db.prepare(
		`INSERT INTO login_attempts (key, count, last_at, locked_until) VALUES (?, ?, ?, ?)
		 ON CONFLICT (key) DO UPDATE SET count = excluded.count, last_at = excluded.last_at,
		 locked_until = excluded.locked_until`
	).run(key, count, now, lockedUntil);
	return 0;
}

/** Checks name and password. Failed attempts count for the same lock as at the login. */
export async function confirmPassword(
	db: DatabaseSync,
	input: { name: string; password: string; address: string },
	now = Date.now()
): Promise<{ ok: true; userId: number } | Refusal> {
	const key = attemptKey(input.address);
	const lockedUntil = registerAttempt(db, key, now);
	if (lockedUntil > 0) {
		return { ok: false, reason: 'locked', minutes: Math.ceil((lockedUntil - now) / 60_000) };
	}
	const user = db
		.prepare('SELECT id, password_hash FROM users WHERE name = ?')
		.get(input.name) as { id: number; password_hash: string } | undefined;
	const valid = await verifyPassword(input.password, user?.password_hash ?? DUMMY_HASH);
	if (!user || !valid) return { ok: false, reason: 'wrong' };

	db.prepare('DELETE FROM login_attempts WHERE key = ?').run(key);
	return { ok: true, userId: user.id };
}

export async function login(
	db: DatabaseSync,
	input: { name: string; password: string; address: string },
	now = Date.now()
): Promise<LoginResult> {
	const result = await confirmPassword(db, input, now);
	return result.ok ? { ok: true, token: createSession(db, result.userId, now) } : result;
}
