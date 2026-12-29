import { Agent, request } from 'node:https';
import type { ProxmoxConfig } from '../config.ts';
import { parseForeign } from '../foreign-json.ts';
import { ProxmoxError, type ProxmoxErrorKind } from './source.ts';

const CONNECT_TIMEOUT_MS = 3_000;
const RESPONSE_TIMEOUT_MS = 10_000;
const MAX_BODY_BYTES = 20 * 1024 * 1024;

export function isCertificateError(code: string): boolean {
	return /CERT|ISSUER|LEAF_SIGNATURE|CRL|ERR_TLS/.test(code);
}

function kindForStatus(status: number): ProxmoxErrorKind {
	if (status === 401) return 'auth';
	if (status === 403) return 'forbidden';
	// Proxmox uses 595..599 when the node it forwards to does not answer.
	if (status >= 595 && status <= 599) return 'node';
	return 'other';
}

type Method = 'GET' | 'POST';

/** The only changes this client can request. Everything else is refused before it is sent. */
const ALLOWED_POST = /^\/nodes\/[A-Za-z0-9-]+\/(lxc|qemu)\/\d{3,9}\/status\/(start|shutdown|reboot|stop)$/;

/** Minimal client for the Proxmox API: reads everything, changes only the power state of guests. */
export class ProxmoxClient {
	readonly #config: ProxmoxConfig;
	readonly #agent: Agent;
	readonly #actionAgent: Agent;
	#preferred = 0;

	constructor(config: ProxmoxConfig) {
		this.#config = config;
		// Certificate checks stay on. Without a CA file the system store is used.
		this.#agent = new Agent({ keepAlive: true, maxSockets: 8, ca: config.ca });
		this.#actionAgent = new Agent({ keepAlive: false, ca: config.ca });
	}

	get(path: string, query: Record<string, string> = {}): Promise<unknown> {
		return this.#send('GET', path, query);
	}

	post(path: string, params: Record<string, string> = {}): Promise<unknown> {
		if (!ALLOWED_POST.test(path)) throw new Error(`Nicht erlaubter Auftrag: ${path}`);
		return this.#send('POST', path, params);
	}

	/** Tries the hosts one after another and stays with the first that can be reached. */
	async #send(method: Method, path: string, query: Record<string, string>): Promise<unknown> {
		const { urls } = this.#config;
		const start = this.#preferred;
		let lastError: unknown;
		for (let i = 0; i < urls.length; i++) {
			const index = (start + i) % urls.length;
			const base = urls[index];
			if (!base) continue;
			try {
				const data = await this.#request(method, base, path, query);
				this.#preferred = index;
				return data;
			} catch (error) {
				lastError = error;
				const tryNext =
					error instanceof ProxmoxError &&
					(error.kind === 'unreachable' || error.kind === 'certificate') &&
					// An action that may already have arrived must not be sent twice.
					(method === 'GET' || !error.sent);
				if (!tryNext) throw error;
			}
		}
		throw lastError;
	}

	#request(method: Method, base: URL, path: string, query: Record<string, string>): Promise<unknown> {
		const url = new URL(`/api2/json${path}`, base);
		const params = new URLSearchParams(query).toString();
		const body = method === 'POST' ? params : '';
		if (method === 'GET') url.search = params;
		const where = `${base.host} ${path}`;

		return new Promise((resolve, reject) => {
			let connected = false;
			const fail = (kind: ProxmoxErrorKind, detail: string) => {
				clearTimeout(connectTimer);
				clearTimeout(responseTimer);
				reject(new ProxmoxError(kind, `${where}: ${detail}`, connected));
				req.destroy();
			};
			const req = request(
				url,
				{
					method,
					// A kept connection may be closed at any time, which is only harmless for reading.
					agent: method === 'GET' ? this.#agent : this.#actionAgent,
					headers: {
						accept: 'application/json',
						...(method === 'POST'
							? {
									'content-type': 'application/x-www-form-urlencoded',
									'content-length': Buffer.byteLength(body)
								}
							: {}),
						authorization: `PVEAPIToken=${this.#config.tokenId}=${this.#config.tokenSecret}`
					}
				},
				(res) => {
					const chunks: Buffer[] = [];
					let size = 0;
					res.on('data', (chunk: Buffer) => {
						size += chunk.length;
						if (size > MAX_BODY_BYTES) fail('other', 'Answer is too large');
						else chunks.push(chunk);
					});
					res.on('error', (error) => fail('unreachable', error.message));
					res.on('end', () => {
						const status = res.statusCode ?? 0;
						if (status !== 200) {
							return fail(kindForStatus(status), `${status} ${res.statusMessage ?? ''}`.trim());
						}
						try {
							const body = parseForeign(Buffer.concat(chunks).toString('utf8')) as { data?: unknown };
							clearTimeout(responseTimer);
							resolve(body.data);
						} catch {
							fail('other', 'Answer is not valid JSON');
						}
					});
				}
			);
			const connectTimer = setTimeout(
				() => fail('unreachable', 'keine Verbindung innerhalb von 3 Sekunden'),
				CONNECT_TIMEOUT_MS
			);
			const responseTimer = setTimeout(
				() => fail('timeout', 'keine Antwort innerhalb von 10 Sekunden'),
				RESPONSE_TIMEOUT_MS
			);
			req.on('socket', (socket) => {
				const ready = () => {
					connected = true;
					clearTimeout(connectTimer);
				};
				if (req.reusedSocket) ready();
				else socket.once('secureConnect', ready);
			});
			req.on('error', (error: NodeJS.ErrnoException) => {
				const code = error.code ?? '';
				fail(isCertificateError(code) ? 'certificate' : 'unreachable', code || error.message);
			});
			req.end(body);
		});
	}
}
