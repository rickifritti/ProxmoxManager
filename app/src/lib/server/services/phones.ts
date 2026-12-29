import { createPrivateKey, sign, type KeyObject } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { connect } from 'node:http2';
import { keep, type Kept } from '../../i18n/kept.ts';
import { sessionHash } from '../auth/sessions.ts';
import { getSetting, setSetting } from '../db/settings.ts';
import { NotifyError, type Message } from './notify.ts';

/**
 * Messages straight to the app for the iPhone, through Apple. Apple only takes them with a key from the
 * developer account that has published the app. It is a secret of that person, so it is never part of the project.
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

/** `session` is the token of the app that is signed in. Signing out ends the messages too, see the trigger in the database. */
export function addPhone(db: DatabaseSync, { token, appId, name, session }: { token: string; appId: string; name: string; session: string }, now = Date.now()): void {
	db.prepare(
		`INSERT INTO phones (token, app_id, name, session, added_at) VALUES (?, ?, ?, ?, ?)
		 ON CONFLICT (token) DO UPDATE SET app_id = excluded.app_id, name = excluded.name, session = excluded.session`
	).run(token, appId, name, sessionHash(session), Math.floor(now / 1000));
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

interface Row {
	id: number;
	token: string;
	app_id: string;
	sandbox: number;
}

/** Sends to all phones. Throws NotifyError with a text for the user if none of them got it. */
export async function sendToPhones(db: DatabaseSync, message: Message, post: Post = postHttp2, now = Math.floor(Date.now() / 1000)): Promise<void> {
	const key = getAppleKey(db);
	if (!key) throw new NotifyError(keep((x) => x.notify.phone.failed.noKey));
	const body = JSON.stringify(toApple(message));
	const send = ({ token, app_id }: Row, host: string) =>
		post(host, `/3/device/${token}`, {
			authorization: `bearer ${signature(key, now)}`,
			'apns-topic': app_id,
			'apns-push-type': 'alert',
			'apns-priority': message.priority > 2 ? '10' : '5',
			'apns-expiration': String(now + KEEP_SECONDS)
		}, body);

	async function reach(phone: Row): Promise<Kept | null> {
		try {
			let answer = await send(phone, HOSTS[phone.sandbox]!);
			// An app straight from Xcode is only known to the server for tests, one from TestFlight or the App Store only to the other.
			if (answer.reason === 'BadDeviceToken') {
				const other = phone.sandbox ? 0 : 1;
				answer = await send(phone, HOSTS[other]);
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

	const phones = db.prepare('SELECT id, token, app_id, sandbox FROM phones').all() as unknown as Row[];
	const results = await Promise.all(phones.map(reach));
	if (results.includes(null)) return;
	throw new NotifyError(results[0] ?? keep((x) => x.notify.phone.failed.gone));
}
