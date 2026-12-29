import { generateKeyPairSync, verify } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http2';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { show } from '../../src/lib/i18n/kept.ts';
import { createSession, deleteSession, endSessions, SESSION_SECONDS } from '../../src/lib/server/auth/sessions.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { parseAppleKey } from '../../src/lib/server/services/input.ts';
import { NotifyError, type Message } from '../../src/lib/server/services/notify.ts';
import {
	addPhone, hasPhoneOf, listPhones, postHttp2, sendToPhones, setAppleKey, signature, toApple, type Answer, type Post
} from '../../src/lib/server/services/phones.ts';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const key = { key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), keyId: 'AB12CD34EF', teamId: 'TEAM123456' };
const message: Message = { title: 'Paperless läuft nicht', text: 'Er ist aus.', priority: 4, tag: 'rotating_light', path: '/dienst/201' };
const [one, two] = ['a'.repeat(64), 'b'.repeat(64)];
const NOW = 1_800_000_000;

let db: DatabaseSync;
let session: string;
beforeEach(() => {
	db = openDatabase(':memory:');
	db.prepare("INSERT INTO users (id, name, password_hash, created_at) VALUES (1, 'demo', '', 0)").run();
	session = createSession(db, 1);
	setAppleKey(db, key);
});
const add = (token: string, of = session) => addPhone(db, { token, appId: 'de.example.app', name: 'iPhone', session: of });

describe('Wer Nachrichten bekommt', () => {
	it('ein iPhone steht einmal in der Liste, auch wenn Apple ihm eine neue Adresse gibt', () => {
		add(one);
		add(one);
		add(two);
		expect(listPhones(db)).toHaveLength(1);
		expect(db.prepare('SELECT token FROM phones').get()).toMatchObject({ token: two });
	});
	it('nach dem Abmelden kommt nichts mehr, auch wenn ein anderes Gerät es beendet', () => {
		add(one);
		deleteSession(db, session);
		expect(listPhones(db)).toHaveLength(0);
		const [other, current] = [createSession(db, 1), createSession(db, 1)];
		add(two, other);
		expect(hasPhoneOf(db, other)).toBe(true);
		endSessions(db, 1, current);
		expect(listPhones(db)).toHaveLength(0);
	});
	it('eine abgelaufene Anmeldung ändert nichts', () => {
		const old = createSession(db, 1, Date.now() - SESSION_SECONDS * 1000 - 1000);
		add(one, old);
		createSession(db, 1);
		expect(db.prepare('SELECT count(*) AS count FROM sessions').get()).toMatchObject({ count: 2 });
		expect(listPhones(db)).toHaveLength(1);
	});
});

describe('Verschicken über Apple', () => {
	const calls: { host: string; path: string; headers: Record<string, string>; body: string }[] = [];
	const answering = (answer: (host: string, path: string) => Partial<Answer>): Post => (host, path, headers, body) => {
		calls.push({ host, path, headers, body });
		return Promise.resolve({ status: 200, reason: '', ...answer(host, path) });
	};
	const problem = async (answer: Partial<Answer>) => {
		const error = await sendToPhones(db, message, answering(() => answer), NOW).catch((reason: unknown) => reason);
		return error instanceof NotifyError ? show(error.kept) : error;
	};
	beforeEach(() => (calls.length = 0));

	it('unterschreibt mit dem Schlüssel und nennt die App', async () => {
		add(one);
		await sendToPhones(db, message, answering(() => ({})), NOW);
		const [{ host, path, headers, body }] = calls as [(typeof calls)[0]];
		expect([host, path]).toEqual(['https://api.push.apple.com', `/3/device/${one}`]);
		expect(headers).toMatchObject({ 'apns-topic': 'de.example.app', 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-expiration': String(NOW + 86_400) });
		expect(JSON.parse(body)).toEqual({ aps: { alert: { title: message.title, body: message.text }, sound: 'default', 'interruption-level': 'active' }, path: '/dienst/201' });
		const [head, claims, proof] = headers.authorization!.replace('bearer ', '').split('.') as [string, string, string];
		const read = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString()) as unknown;
		expect([read(head), read(claims)]).toEqual([{ alg: 'ES256', kid: key.keyId }, { iss: key.teamId, iat: NOW }]);
		expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(proof, 'base64url'))).toBe(true);
	});
	it('erneuert die Unterschrift rechtzeitig, aber nicht bei jeder Nachricht', () => {
		const first = signature(key, NOW + 10_000);
		expect(signature(key, NOW + 10_000 + 1200)).toBe(first);
		expect(signature(key, NOW + 10_000 + 3000)).not.toBe(first);
	});
	it('findet eine App direkt aus Xcode und merkt sich das', async () => {
		add(one);
		const post = answering((host) => (host.includes('sandbox') ? {} : { status: 400, reason: 'BadDeviceToken' }));
		await sendToPhones(db, message, post, NOW);
		await sendToPhones(db, message, post, NOW);
		expect(calls.map(({ host }) => host.includes('sandbox'))).toEqual([false, true, true]);
	});
	it('vergisst ein iPhone, auf dem es die App nicht mehr gibt', async () => {
		add(one);
		expect(await problem({ status: 410, reason: 'Unregistered' })).toContain('nimmt keine Nachrichten mehr an');
		expect(listPhones(db)).toHaveLength(0);
	});
	it('ein iPhone reicht, damit es als verschickt gilt', async () => {
		add(one);
		add(two, createSession(db, 1));
		await sendToPhones(db, message, answering((_, path) => (path.endsWith(one) ? { status: 500 } : {})), NOW);
		expect(listPhones(db)).toHaveLength(2);
	});
	it('nennt den Grund und behält das iPhone', async () => {
		add(one);
		expect(await problem({ status: 403, reason: 'InvalidProviderToken' })).toContain('Apple lehnt den Schlüssel ab');
		expect(await problem({ status: 400, reason: 'DeviceTokenNotForTopic' })).toContain('gehört nicht zu dieser App');
		expect(await problem({ status: 429, reason: 'TooManyRequests' })).toContain('zu viele Nachrichten');
		expect(await problem({ status: 500, reason: 'InternalServerError' })).toBe('Apple hat die Nachricht abgelehnt (InternalServerError).');
		const offline = await sendToPhones(db, message, () => Promise.reject(new Error('weg')), NOW).catch((error: NotifyError) => show(error.kept));
		expect(offline).toContain('Apple ist nicht erreichbar');
		setAppleKey(db, null);
		expect(await problem({})).toContain('fehlt noch der Schlüssel');
		expect(listPhones(db)).toHaveLength(1);
	});
	it('gute Nachrichten klingeln nicht, und lange werden gekürzt', () => {
		expect(toApple({ ...message, priority: 2 }).aps).toMatchObject({ 'interruption-level': 'passive' });
		expect(toApple({ ...message, priority: 2 }).aps).not.toHaveProperty('sound');
		expect(toApple({ ...message, path: '/updates?art=os' }).path).toBe('/updates');
		expect(Buffer.byteLength(JSON.stringify(toApple({ ...message, title: '„ä“'.repeat(200), text: '„ü“'.repeat(2000) })))).toBeLessThan(4096);
	});
	it('spricht HTTP/2', async () => {
		let seen: IncomingHttpHeaders = {};
		let body = '';
		const server = createServer((request, response) => {
			seen = request.headers;
			request.on('data', (part: Buffer) => (body += part.toString()));
			request.on('end', () => response.writeHead(410).end('{"reason":"Unregistered","timestamp":1}'));
		});
		await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
		const host = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
		expect(await postHttp2(host, '/3/device/x', { 'apns-topic': 'a.b' }, '{"path":"/"}')).toEqual({ status: 410, reason: 'Unregistered' });
		expect([seen[':path'], seen['apns-topic'], body]).toEqual(['/3/device/x', 'a.b', '{"path":"/"}']);
		await new Promise((done) => server.close(done));
		await expect(postHttp2(host, '/', {}, '')).rejects.toThrow();
	});
});

it('nimmt nur einen Schlüssel an, wie ihn Apple ausgibt', () => {
	const parse = (change: Record<string, string>) => {
		const form = new FormData();
		for (const [name, value] of Object.entries({ ...key, ...change })) form.set(name, value);
		return parseAppleKey(form);
	};
	expect(parse({ keyId: ' ab12cd34ef ', key: `\n${key.key}\n` })).toMatchObject({ ok: true, value: { keyId: 'AB12CD34EF' } });
	expect(parse({ keyId: 'kurz' }).ok).toBe(false);
	expect(parse({ key: 'quatsch' }).ok).toBe(false);
	const other = generateKeyPairSync('ec', { namedCurve: 'secp384r1' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
	expect(parse({ key: other }).ok).toBe(false);
});
