import { Agent, request } from 'node:https';
import type { BackupChoice, HelperJob, JobState, JobStep } from '../../types.ts';
import type { HelperConfig } from '../config.ts';
import { parseForeign } from '../foreign-json.ts';
import { isCertificateError } from '../proxmox/client.ts';
import { HelperError, type HelperContainer, type HelperHostSystem, type HelperPackage, type HelperSource, type HelperSystem, type LogChunk } from './source.ts';

const MAX_BODY_BYTES = 5 * 1024 * 1024;

type Raw = Record<string, unknown>;
const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

function rows(value: unknown): Raw[] {
	if (!Array.isArray(value)) throw new HelperError('other', 'Unexpected answer: not a list');
	return value.filter(isRaw);
}

function parseJob(row: Raw): HelperJob {
	return {
		id: String(row.id),
		type: row.type === 'rollback' || row.type === 'cleanup' ? row.type : 'update',
		kind: row.kind === 'os' ? 'os' : 'app',
		ref: text(row.ref),
		target: text(row.target),
		vmid: Number(row.vmid),
		backup: text(row.backup) as BackupChoice | null,
		state: String(row.state) as JobState,
		step: String(row.step) as JobStep,
		error: text(row.error),
		detail: text(row.detail),
		snapshot: text(row.snapshot),
		snapshotDeleted: row.snapshotDeleted === true,
		backedUp: row.backedUp === true,
		rolledBack: row.rolledBack === true,
		noRollback: text(row.noRollback),
		verified: row.verified === 'ok' || row.verified === 'failed' ? row.verified : null,
		changes: Array.isArray(row.changes)
			? row.changes.filter(isRaw).map((c) => ({ name: String(c.name), from: String(c.from), to: String(c.to) }))
			: [],
		rebootRequired: row.rebootRequired === true,
		packages: Number(row.packages) || 0,
		restarted: row.restarted === true,
		startedAt: Number(row.startedAt),
		endedAt: Number(row.endedAt) || null
	};
}

const strings = (value: unknown): Record<string, string> =>
	Object.fromEntries(Object.entries(isRaw(value) ? value : {}).map(([name, entry]) => [name, String(entry)]));

function parseContainer(row: Raw): HelperContainer {
	return {
		vmid: Number(row.vmid),
		error: text(row.error),
		script: text(row.script) ?? '',
		retired: row.retired === true,
		versions: strings(row.versions),
		os: text(row.os),
		packages: isRaw(row.packages) ? strings(row.packages) : null
	};
}

const parsePackage = (row: Raw): HelperPackage => ({
	name: String(row.name),
	from: text(row.from),
	to: String(row.to),
	security: row.security === true,
	foreign: row.foreign === true,
	source: text(row.source),
	sourceFrom: text(row.sourceFrom),
	sourceTo: text(row.sourceTo)
});

function parseSystem(row: Raw): HelperSystem {
	return {
		vmid: Number(row.vmid),
		supported: row.supported === true,
		name: text(row.name) ?? 'Linux',
		packages: Number(row.packages) || 0,
		security: Number(row.security) || 0,
		other: Array.isArray(row.other) ? row.other.map(String) : [],
		list: Array.isArray(row.list) ? row.list.filter(isRaw).map(parsePackage) : null,
		error: text(row.error),
		checkedAt: Number(row.checkedAt) || null
	};
}

function parseHostSystem(row: unknown): HelperHostSystem {
	if (!isRaw(row)) throw new HelperError('other', 'Unexpected answer');
	const system = parseSystem(row);
	return {
		...system,
		// Here the helper always knows the list. It leaves it out if nothing waits.
		list: system.list ?? [],
		incomplete: row.incomplete === true,
		enterprise: row.enterprise === true,
		restart: row.restart === true
	};
}

export function createRealHelper({ urls, tokens, ca }: HelperConfig): HelperSource {
	// Certificate checks stay on. The helper uses the certificate of its Proxmox host.
	const agent = new Agent({ keepAlive: false, ca });

	function send(node: string, path: string, body?: unknown, limitMs = 10_000): Promise<unknown> {
		const base = urls.get(node);
		if (!base) return Promise.reject(new HelperError('missing', `No entry for ${node} in HELPERS`));
		const payload = body === undefined ? null : JSON.stringify(body);
		return new Promise((resolve, reject) => {
			let connected = false;
			const fail = (kind: ConstructorParameters<typeof HelperError>[0], detail: string, code: string | null = null) => {
				clearTimeout(connectTimer);
				clearTimeout(answerTimer);
				reject(new HelperError(kind, `${base.host}: ${detail}`, code, payload !== null && connected && kind !== 'refused' && kind !== 'auth'));
				req.destroy();
			};
			const req = request(
				new URL(path, base),
				{
					method: payload === null ? 'GET' : 'POST',
					agent,
					headers: {
						authorization: `Bearer ${tokens.get(node)}`,
						...(payload === null
							? {}
							: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) })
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
						// Only an old helper does not know one of these addresses.
						if (res.statusCode === 404 && !res.headers['content-type']?.includes('json')) {
							return fail('refused', '404 The helper does not know this request', 'outdated');
						}
						let answer: unknown;
						try {
							answer = parseForeign(Buffer.concat(chunks).toString('utf8'));
						} catch {
							return fail('other', 'Answer is not valid JSON');
						}
						const status = res.statusCode ?? 0;
						if (status === 200 || status === 201) {
							clearTimeout(answerTimer);
							return resolve(answer);
						}
						const { error, detail } = isRaw(answer) ? answer : {};
						const code = text(error) ?? 'internal';
						const isAccess = code === 'wrong_token' || code === 'wrong_address';
						fail(isAccess ? 'auth' : 'refused', `${status} ${code} ${text(detail) ?? ''}`.trim(), code);
					});
				}
			);
			const connectTimer = setTimeout(() => fail('unreachable', 'keine Verbindung innerhalb von 3 Sekunden'), 3_000);
			const answerTimer = setTimeout(() => fail('other', 'keine rechtzeitige Antwort'), limitMs);
			req.on('socket', (socket) =>
				socket.once('secureConnect', () => {
					connected = true;
					clearTimeout(connectTimer);
				})
			);
			req.on('error', (error: NodeJS.ErrnoException) => {
				const code = error.code ?? '';
				fail(isCertificateError(code) ? 'certificate' : 'unreachable', code || error.message);
			});
			req.end(payload ?? undefined);
		});
	}

	return {
		has: (node) => urls.has(node),
		address: (node) => urls.get(node)?.hostname ?? null,
		sharesToken: (node) => [...tokens].some(([other, token]) => other !== node && token === tokens.get(node)),
		build: async (node) => {
			const info = await send(node, '/v1/info');
			if (!isRaw(info)) throw new HelperError('other', 'Unexpected answer');
			return typeof info.build === 'string' ? info.build : null;
		},
		// Looks into every container, about a second each.
		containers: async (node) => rows(await send(node, '/v1/containers', undefined, 120_000)).map(parseContainer),
		systems: async (node, wait) =>
			rows(await send(node, `/v1/systems${wait ? '?wait=1' : ''}`, undefined, wait ? 10 * 60_000 : 30_000)).map(parseSystem),
		hostSystem: async (node) => parseHostSystem(await send(node, '/v1/host')),
		// Asks every storage, and one on the network can be slow.
		backupFiles: async (node) => {
			const answer = await send(node, '/v1/backups', undefined, 120_000);
			if (!isRaw(answer)) throw new HelperError('other', 'Unexpected answer');
			const files = rows(answer.files).map((row) => ({ vmid: Number(row.vmid), at: Number(row.at) }));
			return { complete: answer.complete === true, files };
		},
		containerLog: async (node, vmid) => {
			const answer = await send(node, `/v1/containers/${vmid}/log`, undefined, 30_000);
			if (!isRaw(answer) || typeof answer.text !== 'string') throw new HelperError('other', 'Unexpected answer');
			return answer.text;
		},
		jobs: async (node) => rows(await send(node, '/v1/jobs')).map(parseJob),
		log: async (node, id, from) => {
			const chunk = await send(node, `/v1/jobs/${encodeURIComponent(id)}/log?from=${from}`);
			if (!isRaw(chunk)) throw new HelperError('other', 'Unexpected answer');
			return { text: String(chunk.text ?? ''), next: Number(chunk.next), running: chunk.running === true } satisfies LogChunk;
		},
		start: async (node, order) => {
			const job = await send(node, '/v1/jobs', order, 30_000);
			if (!isRaw(job)) throw new HelperError('other', 'Unexpected answer', null, true);
			return parseJob(job);
		}
	};
}
