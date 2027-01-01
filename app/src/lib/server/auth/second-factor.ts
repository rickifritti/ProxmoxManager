import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

/** What every authenticator app expects: RFC 6238 with SHA-1, 6 digits and 30 seconds */
const STEP_MS = 30_000;
const DIGITS = 6;
/** Clocks may be off by one step in both directions. */
const TOLERANCE = 1;
/** Time to scan the code and type the first number */
export const SETUP_MS = 15 * 60 * 1000;
export const RECOVERY_CODES = 10;

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** Without characters that look alike */
const READABLE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function toBase32(bytes: Buffer): string {
	const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join('');
	return (bits.match(/.{1,5}/g) ?? []).map((group) => BASE32[parseInt(group.padEnd(5, '0'), 2)]).join('');
}

function fromBase32(text: string): Buffer {
	const bits = [...text].map((char) => BASE32.indexOf(char).toString(2).padStart(5, '0')).join('');
	return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
}

export function codeAt(secret: string, now: number): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(now / STEP_MS)));
	const mac = createHmac('sha1', fromBase32(secret)).update(counter).digest();
	const number = mac.readUInt32BE(mac.at(-1)! & 0xf) & 0x7fffffff;
	return String(number % 10 ** DIGITS).padStart(DIGITS, '0');
}

/** The step a code belongs to. Steps up to `after` are used up. */
function findStep(secret: string, code: string, after: number, now: number): number | null {
	const current = Math.floor(now / STEP_MS);
	for (let step = current - TOLERANCE; step <= current + TOLERANCE; step++) {
		if (step > after && codeAt(secret, step * STEP_MS) === code) return step;
	}
	return null;
}

interface Row {
	secret: string;
	created_at: number;
	active: number;
	last_step: number;
}
const read = (db: DatabaseSync, userId: number) =>
	db.prepare('SELECT * FROM second_factors WHERE user_id = ?').get(userId) as Row | undefined;

export const hasSecondFactor = (db: DatabaseSync, userId: number): boolean => read(db, userId)?.active === 1;

export function secondFactorState(db: DatabaseSync, userId: number): { since: number; codesLeft: number } | null {
	const row = read(db, userId);
	if (row?.active !== 1) return null;
	const { n } = db.prepare('SELECT count(*) AS n FROM recovery_codes WHERE user_id = ?').get(userId) as { n: number };
	return { since: row.created_at, codesLeft: n };
}

/** Returns the new secret. It counts only after confirmSetup. Null if there already is a second factor. */
export function beginSetup(db: DatabaseSync, userId: number, now = Date.now()): string | null {
	if (hasSecondFactor(db, userId)) return null;
	const secret = toBase32(randomBytes(20));
	db.prepare('INSERT OR REPLACE INTO second_factors (user_id, secret, created_at) VALUES (?, ?, ?)').run(userId, secret, now);
	return secret;
}

/** Switches the second factor on and returns the recovery codes, or says what is wrong. */
export function confirmSetup(db: DatabaseSync, userId: number, input: string, now = Date.now()): string[] | 'wrong' | 'expired' {
	const row = read(db, userId);
	if (!row || row.active === 1 || row.created_at < now - SETUP_MS) return 'expired';
	const step = findStep(row.secret, clean(input), 0, now);
	if (step === null) return 'wrong';
	db.prepare('UPDATE second_factors SET active = 1, created_at = ?, last_step = ? WHERE user_id = ?').run(now, step, userId);
	return renewRecoveryCodes(db, userId);
}

const clean = (input: string) => input.replace(/[\s-]/g, '').toUpperCase();
const hashCode = (code: string) => createHash('sha256').update(clean(code)).digest('hex');

/** The old ones stop working. Only hashes are stored. */
export function renewRecoveryCodes(db: DatabaseSync, userId: number): string[] {
	const block = () => Array.from({ length: 5 }, () => READABLE[randomInt(READABLE.length)]).join('');
	const codes = Array.from({ length: RECOVERY_CODES }, () => `${block()}-${block()}`);
	db.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(userId);
	const insert = db.prepare('INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, ?)');
	for (const code of codes) insert.run(userId, hashCode(code));
	return codes;
}

/** Takes a code from the phone or a recovery code. Each one works only once. */
export function useCode(db: DatabaseSync, userId: number, input: string, now = Date.now()): 'phone' | 'recovery' | null {
	const row = read(db, userId);
	if (row?.active !== 1) return null;
	const code = clean(input);
	if (/^\d{6}$/.test(code)) {
		const step = findStep(row.secret, code, row.last_step, now);
		if (step === null) return null;
		db.prepare('UPDATE second_factors SET last_step = ? WHERE user_id = ?').run(step, userId);
		return 'phone';
	}
	const { changes } = db.prepare('DELETE FROM recovery_codes WHERE user_id = ? AND code_hash = ?').run(userId, hashCode(code));
	return changes === 1 ? 'recovery' : null;
}

export function removeSecondFactor(db: DatabaseSync, userId: number): void {
	for (const table of ['second_factors', 'recovery_codes', 'pending_logins']) {
		db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
	}
}

/** What the QR code says. The app on the phone shows both names. */
export const setupAddress = (secret: string, name: string): string =>
	`otpauth://totp/Undryx%20Server:${encodeURIComponent(name)}?secret=${secret}&issuer=Undryx%20Server`;
