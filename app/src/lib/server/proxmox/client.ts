import { Agent, request } from 'node:https';
import type { ProxmoxConfig } from '../config.ts';
import { ProxmoxError, type ProxmoxErrorKind } from './source.ts';

const CONNECT_TIMEOUT_MS = 3_000;
const RESPONSE_TIMEOUT_MS = 10_000;
const MAX_BODY_BYTES = 20 * 1024 * 1024;

function isCertificateError(code: string): boolean {
	return /CERT|ISSUER|LEAF_SIGNATURE|CRL|ERR_TLS/.test(code);
}

function kindForStatus(status: number): ProxmoxErrorKind {
	if (status === 401) return 'auth';
	if (status === 403) return 'forbidden';
	// Proxmox uses 595..599 when the node it forwards to does not answer.
	if (status >= 595 && status <= 599) return 'node';
	return 'other';
}

/** Minimal client for the Proxmox API. It can only read: there is no way to send anything but GET. */
export class ProxmoxClient {
	readonly #config: ProxmoxConfig;
	readonly #agent: Agent;
	#preferred = 0;

	constructor(config: ProxmoxConfig) {
		this.#config = config;
		// Certificate checks stay on. Without a CA file the system store is used.
		this.#agent = new Agent({ keepAlive: true, maxSockets: 8, ca: config.ca });
	}

	/** Tries the hosts one after another and stays with the first that can be reached. */
	async get(path: string, query: Record<string, string> = {}): Promise<unknown> {
		const { urls } = this.#config;
		const start = this.#preferred;
		let lastError: unknown;
		for (let i = 0; i < urls.length; i++) {
			const index = (start + i) % urls.length;
			const base = urls[index];
			if (!base) continue;
			try {
				const data = await this.#request(base, path, query);
				this.#preferred = index;
				return data;
			} catch (error) {
				lastError = error;
				const tryNext =
					error instanceof ProxmoxError &&
					(error.kind === 'unreachable' || error.kind === 'certificate');
				if (!tryNext) throw error;
			}
		}
		throw lastError;
	}

	#request(base: URL, path: string, query: Record<string, string>): Promise<unknown> {
		const url = new URL(`/api2/json${path}`, base);
		url.search = new URLSearchParams(query).toString();
		const where = `${base.host} ${path}`;

		return new Promise((resolve, reject) => {
			const fail = (kind: ProxmoxErrorKind, detail: string) => {
				clearTimeout(connectTimer);
				clearTimeout(responseTimer);
				reject(new ProxmoxError(kind, `${where}: ${detail}`));
				req.destroy();
			};
			const req = request(
				url,
				{
					method: 'GET',
					agent: this.#agent,
					headers: {
						accept: 'application/json',
						authorization: `PVEAPIToken=${this.#config.tokenId}=${this.#config.tokenSecret}`
					}
				},
				(res) => {
					const chunks: Buffer[] = [];
					let size = 0;
					res.on('data', (chunk: Buffer) => {
						size += chunk.length;
						if (size > MAX_BODY_BYTES) fail('other', 'Antwort ist zu groß');
						else chunks.push(chunk);
					});
					res.on('error', (error) => fail('unreachable', error.message));
					res.on('end', () => {
						const status = res.statusCode ?? 0;
						if (status !== 200) {
							return fail(kindForStatus(status), `${status} ${res.statusMessage ?? ''}`.trim());
						}
						try {
							const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { data?: unknown };
							clearTimeout(responseTimer);
							resolve(body.data);
						} catch {
							fail('other', 'Antwort ist kein gültiges JSON');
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
				if (req.reusedSocket) clearTimeout(connectTimer);
				else socket.once('secureConnect', () => clearTimeout(connectTimer));
			});
			req.on('error', (error: NodeJS.ErrnoException) => {
				const code = error.code ?? '';
				fail(isCertificateError(code) ? 'certificate' : 'unreachable', code || error.message);
			});
			req.end();
		});
	}
}
