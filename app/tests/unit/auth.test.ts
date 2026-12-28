import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { bearerToken, isPublic, toForm } from '../../src/lib/server/api.ts';
import { attemptKey, confirmPassword, LOCK_MS, login, MAX_ATTEMPTS } from '../../src/lib/server/auth/login.ts';
import { isCommon } from '../../src/lib/server/auth/common-passwords.ts';
import { hashPassword, verifyPassword } from '../../src/lib/server/auth/password.ts';
import {
	createSession,
	csrfMatches,
	deleteSession,
	endedUnused,
	endSessions,
	findSession,
	IDLE_SECONDS,
	listSessions,
	SESSION_SECONDS,
	touchSession,
	useSession
} from '../../src/lib/server/auth/sessions.ts';
import { setPassword } from '../../src/lib/server/auth/users.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';

const good = { name: 'rick', password: 'richtig-langes-passwort', address: '192.168.1.5' };
const bad = { ...good, password: 'falsch' };
let db: DatabaseSync;
const journal = vi.spyOn(console, 'log');

beforeEach(() => {
	db = openDatabase(':memory:');
	journal.mockReset();
});

describe('Passwort', () => {
	it('wird gehasht und nur mit dem richtigen Wert bestätigt', async () => {
		const hash = await hashPassword('geheim');
		expect(hash).not.toContain('geheim');
		expect(await verifyPassword('geheim', hash)).toBe(true);
		expect(await verifyPassword('Geheim', hash)).toBe(false);
	});
	it('lehnt beschädigte Hashes ab', async () => {
		expect(await verifyPassword('x', 'kaputt')).toBe(false);
	});
});

it('erkennt häufige Passwörter und den eigenen Namen', () => {
	for (const common of ['qwerty123456', 'QWERTY123456', 'ProxmoxManager', 'Rick-Der-Admin']) expect(isCommon(common, 'rick-der-admin')).toBe(true);
	for (const fine of ['richtig-langes-passwort', '3f9c0a7be1d25c48aa10', '']) expect(isCommon(fine, 'admin')).toBe(false);
});

describe('Session', () => {
	beforeEach(() => {
		db.exec("INSERT INTO users VALUES (1, 'rick', 'x', 0)");
	});
	it('speichert nur den Hash des Tokens', () => {
		const token = createSession(db, 1);
		expect(JSON.stringify(db.prepare('SELECT * FROM sessions').all())).not.toContain(token);
		expect(findSession(db, token)?.userName).toBe('rick');
	});
	it('läuft ab und lässt sich beenden', () => {
		const token = createSession(db, 1, 1000);
		expect(findSession(db, token, 1000 + SESSION_SECONDS * 1000)).toBeNull();
		deleteSession(db, token);
		expect(findSession(db, token, 1001)).toBeNull();
	});
	describe('endet nach 7 Tagen, in denen niemand die App benutzt', () => {
		const DAY = 86_400_000;
		const device = { address: '10.0.0.1', userAgent: 'x' };
		const known = (token: string, at: number) => findSession(db, token, at) !== null;
		it('auch wenn eine offene Seite sich immer weiter aktualisiert', () => {
			const token = createSession(db, 1, 0, device);
			for (let day = 1; day <= 6; day++) touchSession(db, token, device, day * DAY);
			expect(known(token, IDLE_SECONDS * 1000 - 1)).toBe(true);
			expect(known(token, IDLE_SECONDS * 1000)).toBe(false);
			// Too late: being used again does not bring it back.
			expect(endedUnused(db, token, 8 * DAY)).toBe(true);
			expect(listSessions(db, 1, token, 8 * DAY)).toEqual([]);
		});
		it('Benutzen verlängert sie, aber nie über 30 Tage hinaus', () => {
			const token = createSession(db, 1, 0, device);
			for (let day = 5; day <= 30; day += 5) {
				expect(known(token, day * DAY - 1)).toBe(true);
				useSession(db, token, day * DAY - 1);
			}
			expect(known(token, SESSION_SECONDS * 1000)).toBe(false);
			// That is the normal end, so there is no special message.
			expect(endedUnused(db, token, SESSION_SECONDS * 1000)).toBe(false);
		});
		it('nennt den Grund nur, wenn er stimmt', () => {
			const token = createSession(db, 1, 0);
			expect(endedUnused(db, token, DAY)).toBe(false);
			expect(endedUnused(db, 'fremd', 8 * DAY)).toBe(false);
			// Signing in elsewhere does not take the reason away.
			const other = createSession(db, 1, 8 * DAY);
			expect(endedUnused(db, token, 8 * DAY)).toBe(true);
			// It has ended already, so it does not count when the others are signed out.
			expect(endSessions(db, 1, other, undefined, 8 * DAY)).toBe(0);
			deleteSession(db, token);
			expect(endedUnused(db, token, 8 * DAY)).toBe(false);
		});
	});
	it('prüft den CSRF-Wert', () => {
		expect(csrfMatches('abc', 'abc')).toBe(true);
		for (const wrong of ['abd', 'ab', '', null, undefined]) {
			expect(csrfMatches('abc', wrong)).toBe(false);
		}
	});
});

describe('Anmeldung', () => {
	beforeEach(() => setPassword(db, good.name, good.password));

	it('sperrt nach zu vielen Versuchen auch das richtige Passwort, dann wieder frei', async () => {
		const now = 1_000_000;
		for (let i = 0; i < MAX_ATTEMPTS; i++) {
			expect(await login(db, bad, now)).toEqual({ ok: false, reason: 'wrong' });
		}
		expect(await login(db, good, now)).toEqual({ ok: false, reason: 'locked', minutes: 15 });
		expect((await login(db, { ...good, address: '192.168.1.6' }, now)).ok).toBe(true);
		expect((await login(db, good, now + LOCK_MS + 1)).ok).toBe(true);
	});
	it('lässt gleichzeitige Versuche nicht durchrutschen', async () => {
		const results = await Promise.all(Array.from({ length: 12 }, () => login(db, bad)));
		expect(results.filter((r) => !r.ok && r.reason === 'locked')).toHaveLength(12 - MAX_ATTEMPTS);
	});
	it('zählt nach Erfolg neu', async () => {
		for (let i = 0; i < 3; i++) await login(db, bad);
		await login(db, good);
		for (let i = 0; i < 3; i++) await login(db, bad);
		expect((await login(db, good)).ok).toBe(true);
	});
	it('verrät nicht, ob es den Nutzer gibt', async () => {
		expect(await login(db, { ...bad, name: 'niemand' })).toEqual({ ok: false, reason: 'wrong' });
	});
	it('beendet alte Sessions beim Passwortwechsel', async () => {
		const result = await login(db, good);
		if (!result.ok) throw new Error('Anmeldung erwartet');
		await setPassword(db, good.name, 'neues-langes-passwort');
		expect(findSession(db, result.token)).toBeNull();
	});
	it('schreibt Anmeldungen ins Protokoll, aber nie, was getippt wurde', async () => {
		await login(db, { ...good, address: '::ffff:192.168.1.5' });
		await login(db, { ...bad, name: 'mein-passwort' });
		for (let i = 1; i < MAX_ATTEMPTS + 3; i++) await login(db, bad);
		await confirmPassword(db, { ...good, address: 'fd00:1:2:3::1' });
		const lines = journal.mock.calls.map(([line]) => String(line));
		expect(lines).toEqual([
			'Login successful: name "rick", address 192.168.1.5',
			'Login failed: unknown name, address 192.168.1.5',
			...Array<string>(MAX_ATTEMPTS - 1).fill('Login failed: name "rick", address 192.168.1.5'),
			'Locked for 15 minutes: name "rick", address 192.168.1.5',
			'Password check successful: name "rick", address fd00:1:2:3::1'
		]);
	});
	it('fasst IPv6-Adressen eines Geräts zusammen', () => {
		expect(attemptKey('::ffff:192.168.1.5')).toBe('192.168.1.5');
		expect(attemptKey('fd00:1:2:3::1')).toBe(attemptKey('fd00:1:2:3:aaaa:bbbb:cccc:dddd'));
		expect(attemptKey('fd00:1:2:3::1')).not.toBe(attemptKey('fd00:1:2:4::1'));
		expect(attemptKey('fe80::1%en0')).toBe('fe80:0:0:0');
	});
});

it('fragt das Passwort noch einmal ab, mit derselben Sperre und ohne neue Session', async () => {
	await setPassword(db, good.name, good.password);
	expect((await confirmPassword(db, good)).ok).toBe(true);
	expect(db.prepare('SELECT count(*) AS n FROM sessions').get()).toEqual({ n: 0 });
	for (let i = 0; i < MAX_ATTEMPTS; i++) await confirmPassword(db, bad);
	expect(await confirmPassword(db, good)).toMatchObject({ ok: false, reason: 'locked' });
	expect(await login(db, good)).toMatchObject({ ok: false, reason: 'locked' });
});

describe('Schnittstelle für Apps', () => {
	const from = (authorization?: string) => new Request('https://192.168.1.50/api/v1/home', authorization === undefined ? {} : { headers: { authorization } });
	it('nimmt nur ein Token im passenden Format', () => {
		const token = 'aB3_-'.repeat(8);
		expect(bearerToken(from(`Bearer ${token}`))).toBe(token);
		for (const wrong of [undefined, token, `Basic ${token}`, 'Bearer kurz', `Bearer ${token} ${token}`]) expect(bearerToken(from(wrong))).toBeNull();
	});
	it('nur Anmeldung und Info gehen ohne Session', () => {
		expect(['/api/v1/info', '/api/v1/login', '/api/v1/login/code'].every(isPublic)).toBe(true);
		for (const id of [null, '/api/v1/home', '/api/v1/logout', '/login']) expect(isPublic(id)).toBe(false);
	});
	it('macht aus JSON ein Formular, ohne Objekte durchzulassen', () => {
		const form = toForm({ kind: 'app', remember: true, off: false, vmid: [101, 102], odd: { a: 1 }, none: null });
		expect([...form.entries()]).toEqual([['kind', 'app'], ['remember', 'on'], ['vmid', '101'], ['vmid', '102']]);
	});
});
