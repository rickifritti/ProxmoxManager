import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export const SESSION_SECONDS = 30 * 24 * 60 * 60;
/** Without being used for this long, a session ends early. */
export const IDLE_SECONDS = 7 * 24 * 60 * 60;
/** Between password and code */
export const PENDING_SECONDS = 10 * 60;
/** "Last active" does not have to be more exact, and the pages refresh often. */
const SEEN_MS = 5 * 60 * 1000;

export interface Session {
	userId: number;
	userName: string;
	csrfToken: string;
}

/** Where a request comes from */
export interface Device {
	address: string;
	userAgent: string;
}

export interface SessionInfo {
	/** Names the session, but is of no use for signing in */
	id: string;
	current: boolean;
	createdAt: number | null;
	seenAt: number | null;
	address: string | null;
	userAgent: string | null;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
/** Names a session elsewhere in the database, without being of use for signing in */
export const sessionHash = hashToken;
const ID = 'substr(token_hash, 1, 16)';
/** Needs the values of alive(). Sessions that were not used stay in the table until they expire, so that the sign-in page can tell why. */
const ALIVE = 'expires_at > ? AND used_at > ?';
const alive = (now: number) => [now, now - IDLE_SECONDS * 1000] as const;

/** An IPv4 address as people know it, also if the server listens on IPv6 */
export const plainAddress = (address: string) => address.replace(/^::ffff:(?=\d+\.)/i, '');

/** Returns the token for the cookie. Only its hash is stored. */
export function createSession(db: DatabaseSync, userId: number, now = Date.now(), device?: Device): string {
	const token = randomBytes(32).toString('base64url');
	db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
	db.prepare(
		`INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at, created_at, used_at)
		 VALUES (?, ?, ?, ?, ?, ?)`
	).run(hashToken(token), userId, randomBytes(32).toString('base64url'), now + SESSION_SECONDS * 1000, now, now);
	if (device) touchSession(db, token, device, now);
	return token;
}

export function findSession(db: DatabaseSync, token: string, now = Date.now()): Session | null {
	const row = db
		.prepare(
			`SELECT users.id, users.name, sessions.csrf_token FROM sessions
			 JOIN users ON users.id = sessions.user_id
			 WHERE token_hash = ? AND ${ALIVE}`
		)
		.get(hashToken(token), ...alive(now)) as { id: number; name: string; csrf_token: string } | undefined;
	return row ? { userId: row.id, userName: row.name, csrfToken: row.csrf_token } : null;
}

/** Whether a session has only ended because nobody used it */
export function endedUnused(db: DatabaseSync, token: string, now = Date.now()): boolean {
	const row = db.prepare(`SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ? AND NOT (${ALIVE})`).get(hashToken(token), now, ...alive(now));
	return row !== undefined;
}

/** Someone is really there. Only this keeps a session from ending early, an open page does not. */
export function useSession(db: DatabaseSync, token: string, now = Date.now()): void {
	db.prepare('UPDATE sessions SET used_at = ? WHERE token_hash = ? AND used_at < ?').run(now, hashToken(token), now - SEEN_MS);
}

/** Remembers when and from where the last request of a session came, also if a page only refreshes itself. */
export function touchSession(db: DatabaseSync, token: string, device: Device, now = Date.now()): void {
	const address = plainAddress(device.address);
	db.prepare(
		`UPDATE sessions SET seen_at = ?, address = ?, user_agent = ?
		 WHERE token_hash = ? AND (seen_at IS NULL OR seen_at < ? OR address IS NOT ?)`
	).run(now, address, device.userAgent.slice(0, 300), hashToken(token), now - SEEN_MS, address);
}

export function deleteSession(db: DatabaseSync, token: string): void {
	db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}

/** This device first, then the others by when they were last used */
export function listSessions(db: DatabaseSync, userId: number, token: string, now = Date.now()): SessionInfo[] {
	const rows = db
		.prepare(
			`SELECT ${ID} AS id, token_hash = ? AS current, created_at, seen_at, address, user_agent FROM sessions
			 WHERE user_id = ? AND ${ALIVE} ORDER BY current DESC, seen_at DESC`
		)
		.all(hashToken(token), userId, ...alive(now)) as unknown as {
		id: string; current: number; created_at: number | null; seen_at: number | null; address: string | null; user_agent: string | null;
	}[];
	return rows.map((row) => ({
		id: row.id, current: row.current === 1, createdAt: row.created_at, seenAt: row.seen_at, address: row.address, userAgent: row.user_agent
	}));
}

/** Ends one session of the user, or without an id all but the current one. Returns how many it were. */
export function endSessions(db: DatabaseSync, userId: number, currentToken: string, id?: string, now = Date.now()): number {
	const others = `DELETE FROM sessions WHERE user_id = ? AND token_hash <> ? AND ${ALIVE}`;
	const { changes } = id === undefined
		? db.prepare(others).run(userId, hashToken(currentToken), ...alive(now))
		: db.prepare(`${others} AND ${ID} = ?`).run(userId, hashToken(currentToken), ...alive(now), id);
	return Number(changes);
}

/** For someone whose password was right and whose code is still missing. Opens nothing but the question for the code. */
export function createPending(db: DatabaseSync, userId: number, now = Date.now()): string {
	const token = randomBytes(32).toString('base64url');
	db.prepare('DELETE FROM pending_logins WHERE expires_at <= ?').run(now);
	db.prepare('INSERT INTO pending_logins (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
		hashToken(token), userId, now + PENDING_SECONDS * 1000
	);
	return token;
}

export function findPending(db: DatabaseSync, token: string, now = Date.now()): { userId: number; userName: string } | null {
	const row = db
		.prepare(
			`SELECT users.id, users.name FROM pending_logins JOIN users ON users.id = pending_logins.user_id
			 WHERE token_hash = ? AND expires_at > ?`
		)
		.get(hashToken(token), now) as { id: number; name: string } | undefined;
	return row ? { userId: row.id, userName: row.name } : null;
}

export function deletePending(db: DatabaseSync, token: string): void {
	db.prepare('DELETE FROM pending_logins WHERE token_hash = ?').run(hashToken(token));
}

export function csrfMatches(expected: string, given: unknown): boolean {
	if (typeof given !== 'string') return false;
	const a = Buffer.from(expected);
	const b = Buffer.from(given);
	return a.length === b.length && timingSafeEqual(a, b);
}
