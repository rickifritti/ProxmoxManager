import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceName } from '../../src/lib/devices.ts';
import { confirmBoth, LOCK_MS, login, loginWithCode, MAX_ATTEMPTS } from '../../src/lib/server/auth/login.ts';
import { hashPassword } from '../../src/lib/server/auth/password.ts';
import { passwordProblem } from '../../src/lib/server/auth/password-rules.ts';
import {
	beginSetup, codeAt, confirmSetup, hasSecondFactor, RECOVERY_CODES, removeSecondFactor, renewRecoveryCodes, secondFactorState, SETUP_MS, setupAddress, toBase32, useCode
} from '../../src/lib/server/auth/second-factor.ts';
import { createSession, endSessions, findPending, findSession, listSessions, PENDING_SECONDS, touchSession } from '../../src/lib/server/auth/sessions.ts';
import { setPassword } from '../../src/lib/server/auth/users.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';

const good = { name: 'rick', password: 'richtig-langes-passwort', address: '192.168.1.5', userAgent: 'Mozilla/5.0 (iPhone) Version/18.0 Safari/604.1' };
const NOW = 1_800_000_000_000;
const STEP = 30_000;
let db: DatabaseSync;
const journal = vi.spyOn(console, 'log');

/** Hashing takes long on purpose, so it is done once. */
const hash = await hashPassword(good.password);

beforeEach(() => {
	db = openDatabase(':memory:');
	journal.mockReset();
	db.prepare('INSERT INTO users (id, name, password_hash, created_at) VALUES (1, ?, ?, 0)').run(good.name, hash);
});

/** Switches it on and returns the secret and the recovery codes. The code of NOW is used up then. */
function setUp(now = NOW) {
	const secret = beginSetup(db, 1, now)!;
	const codes = confirmSetup(db, 1, codeAt(secret, now), now);
	if (typeof codes === 'string') throw new Error(codes);
	return { secret, codes };
}
async function pending(now: number, address = good.address) {
	const result = await login(db, { ...good, address }, now);
	if (!result.ok || !result.needsCode) throw new Error('Frage nach dem Code erwartet');
	return result.token;
}
const enter = (token: string, code: string, now: number, address = good.address) => loginWithCode(db, { pending: token, code, address, userAgent: good.userAgent }, now);

describe('Codes vom Handy', () => {
	it('stimmen mit den Beispielen aus RFC 6238 überein', () => {
		const secret = toBase32(Buffer.from('12345678901234567890'));
		expect(secret).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
		const examples: [number, string][] = [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']];
		for (const [seconds, code] of examples) expect(codeAt(secret, seconds * 1000)).toBe(code);
	});
	it('gelten einen Schritt früher und später, aber nur einmal und nie rückwärts', () => {
		const { secret } = setUp();
		expect(useCode(db, 1, codeAt(secret, NOW), NOW)).toBeNull();
		expect(useCode(db, 1, codeAt(secret, NOW + 3 * STEP), NOW + STEP)).toBeNull();
		const next = codeAt(secret, NOW + 2 * STEP);
		expect(useCode(db, 1, `${next.slice(0, 3)} ${next.slice(3)}`, NOW + STEP)).toBe('phone');
		expect(useCode(db, 1, next, NOW + STEP)).toBeNull();
		expect(useCode(db, 1, codeAt(secret, NOW + STEP), NOW + STEP)).toBeNull();
		expect(useCode(db, 1, codeAt(secret, NOW + 9 * STEP), NOW + 10 * STEP)).toBe('phone');
	});
	it('stehen als Adresse im QR-Code', () => {
		expect(setupAddress('ABC', 'rick & co')).toBe('otpauth://totp/Undryx%20Server:rick%20%26%20co?secret=ABC&issuer=Undryx%20Server');
	});
});

describe('Einrichten', () => {
	it('gilt erst nach dem ersten richtigen Code', async () => {
		const secret = beginSetup(db, 1, NOW)!;
		expect(hasSecondFactor(db, 1)).toBe(false);
		expect(await login(db, good, NOW)).toMatchObject({ ok: true, needsCode: false });
		expect(confirmSetup(db, 1, '000000x', NOW)).toBe('wrong');
		expect(useCode(db, 1, codeAt(secret, NOW), NOW)).toBeNull();
		expect(confirmSetup(db, 1, codeAt(secret, NOW + SETUP_MS + STEP), NOW + SETUP_MS + STEP)).toBe('expired');
		expect(hasSecondFactor(db, 1)).toBe(false);
	});
	it('ersetzt einen eingeschalteten zweiten Faktor nicht', () => {
		const { secret } = setUp();
		expect(beginSetup(db, 1, NOW)).toBeNull();
		expect(confirmSetup(db, 1, codeAt(secret, NOW + STEP), NOW + STEP)).toBe('expired');
	});
	it('gibt Wiederherstellungscodes, die nur einmal gelten und nirgends lesbar stehen', () => {
		const { codes } = setUp();
		expect(new Set(codes).size).toBe(RECOVERY_CODES);
		for (const code of codes) expect(code).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
		expect(JSON.stringify(db.prepare('SELECT * FROM recovery_codes').all())).not.toContain(codes[0]!.slice(0, 5));
		expect(useCode(db, 1, codes[0]!.toLowerCase().replace('-', ' '), NOW)).toBe('recovery');
		expect(useCode(db, 1, codes[0]!, NOW)).toBeNull();
		expect(secondFactorState(db, 1)).toEqual({ since: NOW, codesLeft: RECOVERY_CODES - 1 });
		renewRecoveryCodes(db, 1);
		expect(useCode(db, 1, codes[1]!, NOW)).toBeNull();
		expect(secondFactorState(db, 1)?.codesLeft).toBe(RECOVERY_CODES);
	});
});

describe('Anmeldung mit Code', () => {
	it('gibt erst nach dem Code eine Session', async () => {
		const { secret } = setUp();
		const token = await pending(NOW + STEP);
		expect(findSession(db, token, NOW + STEP)).toBeNull();
		expect(db.prepare('SELECT count(*) AS n FROM sessions').get()).toEqual({ n: 0 });
		const result = enter(token, codeAt(secret, NOW + STEP), NOW + STEP);
		if (!result.ok) throw new Error('Anmeldung erwartet');
		expect(findSession(db, result.token, NOW + STEP)?.userName).toBe('rick');
		// Neither the step nor the code works again.
		expect(enter(token, codeAt(secret, NOW + 2 * STEP), NOW + 2 * STEP)).toEqual({ ok: false, reason: 'expired' });
		expect(enter(await pending(NOW + STEP), codeAt(secret, NOW + STEP), NOW + STEP)).toEqual({ ok: false, reason: 'wrong-code' });
	});
	it('nimmt auch einen Wiederherstellungscode', async () => {
		const { codes } = setUp();
		expect(enter(await pending(NOW), codes[3]!, NOW).ok).toBe(true);
		expect(enter(await pending(NOW), codes[3]!, NOW).ok).toBe(false);
	});
	it('verfällt nach zehn Minuten und beim Wechsel des Passworts', async () => {
		const { codes } = setUp();
		const late = NOW + PENDING_SECONDS * 1000;
		expect(enter(await pending(NOW), codes[0]!, late)).toEqual({ ok: false, reason: 'expired' });
		const token = await pending(NOW);
		await setPassword(db, good.name, 'neues-langes-passwort');
		expect(findPending(db, token, NOW)).toBeNull();
		expect(hasSecondFactor(db, 1)).toBe(true);
	});
	it('das richtige Passwort setzt die Zahl der falschen Codes nicht zurück', async () => {
		const { codes } = setUp();
		for (let i = 0; i < MAX_ATTEMPTS; i++) expect(enter(await pending(NOW), '000000', NOW)).toEqual({ ok: false, reason: 'wrong-code' });
		expect(await login(db, good, NOW)).toMatchObject({ ok: false, reason: 'locked' });
		// The count belongs to the user as well, so another address does not help.
		const elsewhere = await pending(NOW, '192.168.1.77');
		expect(enter(elsewhere, codes[0]!, NOW, '192.168.1.77')).toMatchObject({ ok: false, reason: 'locked' });
		const later = NOW + LOCK_MS + 1;
		expect(enter(await pending(later), codes[0]!, later).ok).toBe(true);
	});
	it('mehrmals nur das Passwort einzugeben sperrt niemanden aus', async () => {
		setUp();
		for (let i = 0; i < MAX_ATTEMPTS * 2; i++) await pending(NOW);
		for (let i = 0; i < MAX_ATTEMPTS; i++) await login(db, { ...good, password: 'falsch' }, NOW);
		expect(await login(db, good, NOW)).toMatchObject({ ok: false, reason: 'locked' });
	});
	it('schreibt jeden Schritt ins Protokoll, aber keinen Code', async () => {
		const { codes } = setUp();
		enter(await pending(NOW), '123456', NOW);
		enter(await pending(NOW), codes[0]!, NOW);
		expect(journal.mock.calls.map(([line]) => String(line).replace(': name "rick", address 192.168.1.5', ''))).toEqual([
			'Login waiting for the code', 'Login failed, wrong code', 'Login waiting for the code', 'Login used a recovery code', 'Login successful'
		]);
	});
	it('Ausschalten braucht Passwort und Code', async () => {
		const { secret } = setUp();
		const now = NOW + STEP;
		const code = codeAt(secret, now);
		expect(await confirmBoth(db, { ...good, password: 'falsch', code }, now)).toEqual({ ok: false, reason: 'wrong' });
		expect(await confirmBoth(db, { ...good, code: '000000' }, now)).toEqual({ ok: false, reason: 'wrong-code' });
		expect(await confirmBoth(db, { ...good, code }, now)).toEqual({ ok: true, userId: 1 });
		removeSecondFactor(db, 1);
		expect(await login(db, good, now)).toMatchObject({ ok: true, needsCode: false });
	});
});

it('ein Passwort, das während der Prüfung geändert wurde, öffnet keine Session', async () => {
	const old = login(db, good);
	db.prepare("UPDATE users SET password_hash = 'anders'").run();
	expect(await old).toEqual({ ok: false, reason: 'wrong' });
});

it('sagt, warum ein neues Passwort nicht geht', () => {
	expect(['kurz', 'x'.repeat(201), 'Qwerty123456', 'richtig-langes-passwort'].map((password) => passwordProblem(password, 'rick'))).toEqual(['short', 'long', 'common', null]);
});

describe('Geräte', () => {
	const device = { address: '::ffff:192.168.1.5', userAgent: good.userAgent };
	it('dieses steht zuerst, danach das zuletzt benutzte', () => {
		const own = createSession(db, 1, NOW, device);
		createSession(db, 1, NOW + 1000, { address: 'fd00::1', userAgent: 'x'.repeat(999) });
		createSession(db, 1, NOW + 2000, device);
		const list = listSessions(db, 1, own, NOW + 3000);
		expect(list.map(({ current, seenAt }) => [current, seenAt])).toEqual([[true, NOW], [false, NOW + 2000], [false, NOW + 1000]]);
		expect(list[0]).toMatchObject({ address: '192.168.1.5', createdAt: NOW, userAgent: good.userAgent });
		expect(list[2]!.userAgent).toHaveLength(300);
		expect(own).not.toContain(list[0]!.id);
	});
	it('merkt sich höchstens alle fünf Minuten, wann es benutzt wurde, eine neue Adresse sofort', () => {
		const token = createSession(db, 1, NOW, device);
		const seen = () => listSessions(db, 1, token, NOW)[0];
		touchSession(db, token, device, NOW + 60_000);
		expect(seen()).toMatchObject({ seenAt: NOW });
		touchSession(db, token, { ...device, address: '10.0.0.2' }, NOW + 61_000);
		expect(seen()).toMatchObject({ seenAt: NOW + 61_000, address: '10.0.0.2' });
	});
	it('abmelden lässt sich eines oder alle anderen, nie das eigene und nie die eines anderen', async () => {
		await setPassword(db, 'mia', 'anderes-langes-passwort');
		const [own, second, third, foreign] = [1, 1, 1, 2].map((user) => createSession(db, user, NOW));
		const idOf = (token: string, user = 1) => listSessions(db, user, token, NOW)[0]!.id;
		expect(endSessions(db, 1, own!, idOf(own!), NOW)).toBe(0);
		expect(endSessions(db, 1, own!, idOf(foreign!, 2), NOW)).toBe(0);
		expect(endSessions(db, 1, own!, idOf(second!), NOW)).toBe(1);
		expect(findSession(db, third!, NOW)).not.toBeNull();
		expect(endSessions(db, 1, own!, undefined, NOW)).toBe(1);
		expect([own, second, third, foreign].map((token) => findSession(db, token!, NOW) !== null)).toEqual([true, false, false, true]);
	});
	it.each([
		['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'iPhone · Safari'],
		['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'iPhone'],
		['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', 'Mac · Chrome'],
		['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0', 'Windows · Edge'],
		['Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', 'Android · Chrome'],
		['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Linux · Firefox'],
		['curl/8.0', null],
		[null, null]
	])('%s heißt %s', (agent, name) => expect(deviceName(agent)).toBe(name));
});

it('nach dem Update der App bleiben alle angemeldet', () => {
	const now = Date.now();
	const dir = mkdtempSync(join(tmpdir(), 'pm-sessions-'));
	try {
		const path = join(dir, 'app.db');
		const before = openDatabase(path, 10);
		before.exec("INSERT INTO users VALUES (1, 'rick', 'x', 0)");
		before.prepare('INSERT INTO sessions VALUES (?, 1, ?, ?)').run(createHash('sha256').update('alt').digest('hex'), 'csrf', now + 1000);
		before.close();
		const after = openDatabase(path);
		expect(findSession(after, 'alt', now)).toEqual({ userId: 1, userName: 'rick', csrfToken: 'csrf' });
		expect(listSessions(after, 1, 'alt', now)).toMatchObject([{ current: true, createdAt: null, seenAt: null, address: null }]);
		touchSession(after, 'alt', { address: '10.0.0.2', userAgent: 'x' }, now);
		expect(listSessions(after, 1, 'alt', now)).toMatchObject([{ createdAt: null, seenAt: now, address: '10.0.0.2' }]);
		after.close();
	} finally {
		rmSync(dir, { recursive: true });
	}
});

it('nach dem Update enden nur Geräte, die schon 7 Tage weg waren', () => {
	const now = Date.now();
	const dir = mkdtempSync(join(tmpdir(), 'pm-sessions-'));
	try {
		const path = join(dir, 'app.db');
		const before = openDatabase(path, 11);
		before.exec("INSERT INTO users VALUES (1, 'rick', 'x', 0)");
		for (const [token, days] of [['neulich', 2], ['lange weg', 9]] as const) {
			const at = now - days * 86_400_000;
			before
				.prepare('INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at, created_at, seen_at) VALUES (?, 1, ?, ?, ?, ?)')
				.run(createHash('sha256').update(token).digest('hex'), 'csrf', at + 30 * 86_400_000, at, at);
		}
		before.close();
		const after = openDatabase(path);
		expect(findSession(after, 'neulich', now)).not.toBeNull();
		expect(findSession(after, 'lange weg', now)).toBeNull();
		after.close();
	} finally {
		rmSync(dir, { recursive: true });
	}
});

it.each([['j', 'ist jetzt aus', false], ['', 'kann sich jetzt anmelden', true]])('Konsole: Antwort „%s“ auf die Frage nach dem zweiten Faktor', (answer, said, stays) => {
	const dir = mkdtempSync(join(tmpdir(), 'pm-factor-'));
	try {
		const run = (input: string) => spawnSync(process.execPath, ['scripts/set-password.ts'], { encoding: 'utf8', input, env: { ...process.env, DATA_DIR: dir, APP_LANGUAGE: 'de' } });
		const typed = 'admin\nlang-genug-1234\nlang-genug-1234\n';
		expect(run(typed).stdout).not.toContain('Zwei-Faktor');
		const file = openDatabase(join(dir, 'app.db'));
		const secret = beginSetup(file, 1, NOW)!;
		confirmSetup(file, 1, codeAt(secret, NOW), NOW);
		expect(run(`${typed}${answer}\n`).stdout).toContain(said);
		expect(hasSecondFactor(file, 1)).toBe(stays);
		file.close();
	} finally {
		rmSync(dir, { recursive: true });
	}
});
