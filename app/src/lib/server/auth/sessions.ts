import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export const SESSION_SECONDS = 30 * 24 * 60 * 60;

export interface Session {
	userName: string;
	csrfToken: string;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Returns the token for the cookie. Only its hash is stored. */
export function createSession(db: DatabaseSync, userId: number, now = Date.now()): string {
	const token = randomBytes(32).toString('base64url');
	db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
	db.prepare(
		'INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)'
	).run(hashToken(token), userId, randomBytes(32).toString('base64url'), now + SESSION_SECONDS * 1000);
	return token;
}

export function findSession(db: DatabaseSync, token: string, now = Date.now()): Session | null {
	const row = db
		.prepare(
			`SELECT users.name, sessions.csrf_token FROM sessions
			 JOIN users ON users.id = sessions.user_id
			 WHERE token_hash = ? AND expires_at > ?`
		)
		.get(hashToken(token), now) as { name: string; csrf_token: string } | undefined;
	return row ? { userName: row.name, csrfToken: row.csrf_token } : null;
}

export function deleteSession(db: DatabaseSync, token: string): void {
	db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}

export function csrfMatches(expected: string, given: unknown): boolean {
	if (typeof given !== 'string') return false;
	const a = Buffer.from(expected);
	const b = Buffer.from(given);
	return a.length === b.length && timingSafeEqual(a, b);
}
