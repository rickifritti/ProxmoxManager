import { createCipheriv, createPrivateKey, randomBytes, sign, type KeyObject } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { connect } from 'node:http2';
import { keep, type Kept } from '../../i18n/kept.ts';
import { sessionHash } from '../auth/sessions.ts';
import { getSetting, setSetting } from '../db/settings.ts';
import { NotifyError, type Message } from './notify.ts';

/**
 * Messages straight to the app for the iPhone, through Apple. Apple only takes them with a key from the
 * developer account that has published the app. It is a secret of that person, so it is never part of the project.
 * Servers without the key can send through a relay that has it, see docs/entwicklung.md. It only gets encrypted messages.
 */
export interface AppleKey {
	/** Contents of the .p8 file */
	key: string;
	keyId: string;
	teamId: string;
}
export interface Phone {
	id: number;
	name: string;
	/** Unix time in seconds */
	addedAt: number;
}

const TIMEOUT_MS = 10_000;
/** The relay waits for Apple itself. */
const RELAY_TIMEOUT_MS = 20_000;
/** Apple refuses a signature after an hour, and new ones more often than every 20 minutes. */
const SIGNATURE_SECONDS = 40 * 60;
/** Someone whose phone was off for longer looks at the app anyway. */
const KEEP_SECONDS = 86_400;

/** null if it is not a key as Apple hands them out */
export function readAppleKey(text: string): KeyObject | null {
	try {
		const key = createPrivateKey(text);
		return key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1' ? key : null;
	} catch {
		return null;
	}
}
export function getAppleKey(db: DatabaseSync): AppleKey | null {
	return JSON.parse(getSetting(db, 'apple_key') ?? 'null') as AppleKey | null;
}
export const setAppleKey = (db: DatabaseSync, key: AppleKey | null) => setSetting(db, 'apple_key', JSON.stringify(key));

export const isPhoneToken = (text: string) => /^[0-9a-f]{64,200}$/.test(text);
export const isAppId = (text: string) => /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(text) && text.length <= 155;

/** 32 bytes that only the phone and this server know */
export const isMessageKey = (text: string) => /^[A-Za-z0-9+/]{43}=$/.test(text);

export interface NewPhone {
	token: string;
	appId: string;
	name: string;
	/** null for an app that cannot read encrypted messages */
	messageKey: string | null;
}

/** `session` is the token of the app that is signed in. Signing out ends the messages too, see the trigger in the database. */
export function addPhone(db: DatabaseSync, { token, appId, name, messageKey, session }: NewPhone & { session: string }, now = Date.now()): void {
	db.prepare(
		`INSERT INTO phones (token, app_id, name, message_key, session, added_at) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT (token) DO UPDATE SET app_id = excluded.app_id, name = excluded.name, message_key = excluded.message_key, session = excluded.session`
	).run(token, appId, name, messageKey, sessionHash(session), Math.floor(now / 1000));
	// Apple gives a phone a new address now and then.
	db.prepare('DELETE FROM phones WHERE session = ? AND token <> ?').run(sessionHash(session), token);
}
export const listPhones = (db: DatabaseSync): Phone[] =>
	(db.prepare('SELECT id, name, added_at FROM phones ORDER BY added_at, id').all() as { id: number; name: string; added_at: number }[]).map(
		({ id, name, added_at }) => ({ id, name, addedAt: added_at })
	);
export const removePhone = (db: DatabaseSync, id: number) => void db.prepare('DELETE FROM phones WHERE id = ?').run(id);
export const removePhoneOf = (db: DatabaseSync, session: string) => void db.prepare('DELETE FROM phones WHERE session = ?').run(sessionHash(session));
export const hasPhoneOf = (db: DatabaseSync, session: string): boolean => db.prepare('SELECT 1 FROM phones WHERE session = ?').get(sessionHash(session)) !== undefined;

const HOSTS = ['https://api.push.apple.com', 'https://api.sandbox.push.apple.com'] as const;

export interface Answer {
	status: number;
	/** A word from Apple, such as "BadDeviceToken" */
	reason: string;
}
export type Post = (host: string, path: string, headers: Record<string, string>, body: string) => Promise<Answer>;

/** Apple only speaks HTTP/2, which fetch does not. */
export const postHttp2: Post = (host, path, headers, body) =>
	new Promise((resolve, reject) => {
		const session = connect(host);
		const fail = (error: Error) => {
			clearTimeout(timer);
			session.destroy();
			reject(error);
		};
		const timer = setTimeout(() => fail(new Error('timeout')), TIMEOUT_MS);
		session.on('error', fail);
		const request = session.request({ ':method': 'POST', ':path': path, ...headers });
		let status = 0;
		let text = '';
		request.setEncoding('utf8');
		request.on('response', (answer) => (status = Number(answer[':status'])));
		request.on('data', (part: string) => (text += part));
		request.on('error', fail);
		request.on('end', () => {
			clearTimeout(timer);
			session.close();
			if (status === 0) return reject(new Error('no answer'));
			let reason = '';
			try {
				reason = String((JSON.parse(text) as { reason?: unknown }).reason ?? '');
			} catch {
				// Empty if all went well
			}
			resolve({ status, reason });
		});
		request.end(body);
	});

const encode = (value: object | Buffer) => (Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value))).toString('base64url');

let signed: { of: string; at: number; text: string } | undefined;
export function signature({ key, keyId, teamId }: AppleKey, now: number): string {
	const of = `${teamId} ${keyId} ${key}`;
	if (signed?.of === of && now >= signed.at && now - signed.at < SIGNATURE_SECONDS) return signed.text;
	const content = `${encode({ alg: 'ES256', kid: keyId })}.${encode({ iss: teamId, iat: now })}`;
	const proof = sign('sha256', Buffer.from(content), { key: createPrivateKey(key), dsaEncoding: 'ieee-p1363' });
	signed = { of, at: now, text: `${content}.${encode(proof)}` };
	return signed.text;
}

const short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);

/** What the phone gets. Apple takes 4 kB at most. */
export const toApple = ({ title, text, priority, path }: Message) => ({
	aps: {
		alert: { title: short(title, 150), body: short(text, 900) },
		// Good news does not ring.
		...(priority > 2 ? { sound: 'default', 'interruption-level': 'active' } : { 'interruption-level': 'passive' })
	},
	// The app only knows the pages, not what is chosen on them.
	path: path.split('?')[0]!
});

/** What only the phone can read. Encrypted it has to fit into the 4 kB of Apple, and an emoji alone has four bytes. */
export function seal(messageKey: string, { title, text, path }: Pick<Message, 'title' | 'text' | 'path'>): string {
	let most = 900;
	const content = () => Buffer.from(JSON.stringify({ title: short(title, 150), text: short(text, most), path }));
	while (content().length > 2_600 && most > 100) most -= 100;
	const nonce = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', Buffer.from(messageKey, 'base64'), nonce);
	return Buffer.concat([nonce, cipher.update(content()), cipher.final(), cipher.getAuthTag()]).toString('base64');
}

interface Row {
	id: number;
	token: string;
	app_id: string;
	sandbox: number;
	message_key: string | null;
}
export interface Ways {
	/** Address of the relay. null if there is none. */
	relay?: string | null;
	post?: Post;
	load?: typeof fetch;
	now?: number;
}

/** Sends to all phones. Throws NotifyError with a text for the user if none of them got it. */
export async function sendToPhones(db: DatabaseSync, message: Message, { relay = null, post = postHttp2, load = fetch, now = Math.floor(Date.now() / 1000) }: Ways = {}): Promise<void> {
	const key = getAppleKey(db);
	if (!key && !relay) throw new NotifyError(keep((x) => x.notify.phone.failed.noKey));
	const body = JSON.stringify(toApple(message));
	const send = (own: AppleKey, { token, app_id }: Row, host: string) =>
		post(host, `/3/device/${token}`, {
			authorization: `bearer ${signature(own, now)}`,
			'apns-topic': app_id,
			'apns-push-type': 'alert',
			'apns-priority': message.priority > 2 ? '10' : '5',
			'apns-expiration': String(now + KEEP_SECONDS)
		}, body);

	async function viaApple(own: AppleKey, phone: Row): Promise<Kept | null> {
		try {
			let answer = await send(own, phone, HOSTS[phone.sandbox]!);
			// An app straight from Xcode is only known to the server for tests, one from TestFlight or the App Store only to the other.
			if (answer.reason === 'BadDeviceToken') {
				const other = phone.sandbox ? 0 : 1;
				answer = await send(own, phone, HOSTS[other]);
				if (answer.status === 200) db.prepare('UPDATE phones SET sandbox = ? WHERE id = ?').run(other, phone.id);
			}
			if (answer.status === 200) return null;
			// The app was deleted, or the user has switched the messages off.
			if (answer.status === 410 || answer.reason === 'BadDeviceToken') {
				removePhone(db, phone.id);
				return keep((x) => x.notify.phone.failed.gone);
			}
			if (answer.status === 429) return keep((x) => x.notify.phone.failed.tooMany);
			if (answer.reason === 'DeviceTokenNotForTopic' || answer.reason === 'TopicDisallowed') return keep((x) => x.notify.phone.failed.otherApp);
			if (answer.status === 403) return keep((x) => x.notify.phone.failed.key);
			const code = answer.reason || String(answer.status);
			return keep((x) => x.notify.phone.failed.rejected(code));
		} catch {
			return keep((x) => x.notify.phone.failed.unreachable);
		}
	}

	async function viaRelay(address: string, phone: Row): Promise<Kept | null> {
		if (!phone.message_key) return keep((x) => x.notify.phone.failed.oldApp);
		let status: number;
		try {
			const response = await load(new URL('/v1/messages', address), {
				method: 'POST',
				redirect: 'error',
				headers: { 'content-type': 'application/json', 'user-agent': 'notify' },
				body: JSON.stringify({ token: phone.token, urgent: message.priority > 2, message: seal(phone.message_key, message) }),
				signal: AbortSignal.timeout(RELAY_TIMEOUT_MS)
			});
			await response.body?.cancel();
			status = response.status;
		} catch {
			return keep((x) => x.notify.phone.failed.noRelay);
		}
		if (status === 200) return null;
		if (status === 410) {
			removePhone(db, phone.id);
			return keep((x) => x.notify.phone.failed.gone);
		}
		if (status === 422) return keep((x) => x.notify.phone.failed.ownApp);
		if (status === 429) return keep((x) => x.notify.phone.failed.slower);
		return keep((x) => x.notify.phone.failed.relay(status));
	}

	const phones = db.prepare('SELECT id, token, app_id, sandbox, message_key FROM phones').all() as unknown as Row[];
	const results = await Promise.all(phones.map((phone) => (key ? viaApple(key, phone) : viaRelay(relay!, phone))));
	if (results.includes(null)) return;
	throw new NotifyError(results[0] ?? keep((x) => x.notify.phone.failed.gone));
}
