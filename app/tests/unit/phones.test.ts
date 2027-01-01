import { createDecipheriv, generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http2';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { show } from '../../src/lib/i18n/kept.ts';
import { createSession, deleteSession, endSessions, SESSION_SECONDS } from '../../src/lib/server/auth/sessions.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { loadConfig } from '../../src/lib/server/config.ts';
import { parseAppleKey } from '../../src/lib/server/services/input.ts';
import { NotifyError, type Message } from '../../src/lib/server/services/notify.ts';
import {
	addPhone, hasPhoneOf, isMessageKey, listPhones, postHttp2, seal, sendToPhones, setAppleKey, signature, toApple, type Answer, type Post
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
const messageKey = randomBytes(32).toString('base64');
const add = (token: string, of = session, key: string | null = messageKey) => addPhone(db, { token, appId: 'de.example.app', name: 'iPhone', messageKey: key, session: of });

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
		const error = await sendToPhones(db, message, { post: answering(() => answer), now: NOW }).catch((reason: unknown) => reason);
		return error instanceof NotifyError ? show(error.kept) : error;
	};
	beforeEach(() => (calls.length = 0));

	it('unterschreibt mit dem Schlüssel und nennt die App', async () => {
		add(one);
		await sendToPhones(db, message, { post: answering(() => ({})), now: NOW });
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
		await sendToPhones(db, message, { post, now: NOW });
		await sendToPhones(db, message, { post, now: NOW });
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
		await sendToPhones(db, message, { post: answering((_, path) => (path.endsWith(one) ? { status: 500 } : {})), now: NOW });
		expect(listPhones(db)).toHaveLength(2);
	});
	it('nennt den Grund und behält das iPhone', async () => {
		add(one);
		expect(await problem({ status: 403, reason: 'InvalidProviderToken' })).toContain('Apple lehnt den Schlüssel ab');
		expect(await problem({ status: 400, reason: 'DeviceTokenNotForTopic' })).toContain('gehört nicht zu dieser App');
		expect(await problem({ status: 429, reason: 'TooManyRequests' })).toContain('zu viele Nachrichten');
		expect(await problem({ status: 500, reason: 'InternalServerError' })).toBe('Apple hat die Nachricht abgelehnt (InternalServerError).');
		const offline = await sendToPhones(db, message, { post: () => Promise.reject(new Error('weg')), now: NOW }).catch((error: NotifyError) => show(error.kept));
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

describe('Verschicken über den Vermittlungsdienst', () => {
	const relay = 'https://push.example.org';
	const calls: { url: string; body: { token: string; urgent: boolean; message: string } }[] = [];
	const answering = (status: number) =>
		((url: URL, { body }: { body: string }) => {
			calls.push({ url: url.href, body: JSON.parse(body) });
			return Promise.resolve(new Response('{}', { status }));
		}) as unknown as typeof fetch;
	const read = (sealed: string, key = messageKey) => {
		const bytes = Buffer.from(sealed, 'base64');
		const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64'), bytes.subarray(0, 12)).setAuthTag(bytes.subarray(-16));
		return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString()) as { title: string; text: string; path: string };
	};
	const problem = async (status: number) => {
		const error = await sendToPhones(db, message, { relay, load: answering(status) }).catch((reason: unknown) => reason);
		return error instanceof NotifyError ? show(error.kept) : error;
	};
	beforeEach(() => {
		calls.length = 0;
		setAppleKey(db, null);
	});

	it('braucht keinen Schlüssel, und nur das iPhone kann die Nachricht lesen', async () => {
		add(one);
		await sendToPhones(db, message, { relay, load: answering(200) });
		const [{ url, body }] = calls as [(typeof calls)[0]];
		expect(url).toBe('https://push.example.org/v1/messages');
		expect(Object.keys(body).sort()).toEqual(['message', 'token', 'urgent']);
		expect(body).toMatchObject({ token: one, urgent: true });
		expect(JSON.stringify(body)).not.toContain('Paperless');
		expect(read(body.message)).toEqual({ title: message.title, text: message.text, path: message.path });
		expect(() => read(body.message, randomBytes(32).toString('base64'))).toThrow();
	});
	it('verschlüsselt gleiche Nachrichten jedes Mal anders', () => {
		expect(seal(messageKey, message)).not.toBe(seal(messageKey, message));
	});
	it('ein eigener Schlüssel von Apple geht vor', async () => {
		setAppleKey(db, key);
		add(one);
		const hosts: string[] = [];
		await sendToPhones(db, message, { relay, load: answering(200), post: (host) => (hosts.push(host), Promise.resolve({ status: 200, reason: '' })) });
		expect([hosts.length, calls.length]).toEqual([1, 0]);
	});
	it('auch lange Nachrichten passen in die 4 kB von Apple', () => {
		for (const sign of ['a', 'ü', '„', '😀', '"', '\u0001']) {
			const sealed = seal(messageKey, { ...message, title: sign.repeat(500), text: sign.repeat(5000) });
			expect(sealed.length).toBeLessThanOrEqual(3_600);
			expect(read(sealed).text.endsWith('…')).toBe(true);
		}
	});
	it('nennt den Grund und behält das iPhone', async () => {
		add(one);
		expect(await problem(422)).toContain('selbst gebaut');
		expect(await problem(429)).toContain('zu viele Nachrichten');
		expect(await problem(502)).toContain('(Fehler 502)');
		const offline = await sendToPhones(db, message, { relay, load: () => Promise.reject(new Error('weg')) }).catch((error: NotifyError) => show(error.kept));
		expect(offline).toContain('nicht erreichbar');
		expect(listPhones(db)).toHaveLength(1);
	});
	it('vergisst ein iPhone, auf dem es die App nicht mehr gibt', async () => {
		add(one);
		expect(await problem(410)).toContain('nimmt keine Nachrichten mehr an');
		expect(listPhones(db)).toHaveLength(0);
	});
	it('schickt nie etwas Lesbares, wenn die App noch nicht entschlüsseln kann', async () => {
		add(one, session, null);
		expect(await problem(200)).toContain('zu alt');
		expect(calls).toHaveLength(0);
	});
	it('nutzt den Dienst der App, wenn nichts anderes eingetragen ist, und nimmt nur https', () => {
		const relayOf = (address?: string) => loadConfig({ DEMO: '1', PUSH_RELAY: address }).relay;
		expect(relayOf()).toBe('https://push.undryx.com');
		expect(relayOf('https://push.example.org/')).toBe(relay);
		for (const wrong of ['http://push.example.org', 'quatsch', 'https://a:b@push.example.org']) expect(() => relayOf(wrong)).toThrow('PUSH_RELAY');
	});
	it('nimmt nur Schlüssel mit 32 Bytes an', () => {
		expect(isMessageKey(messageKey)).toBe(true);
		for (const wrong of ['', 'quatsch', randomBytes(16).toString('base64'), randomBytes(33).toString('base64')]) expect(isMessageKey(wrong)).toBe(false);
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
