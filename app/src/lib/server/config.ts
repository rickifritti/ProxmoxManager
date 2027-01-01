import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isReleaseKey } from '../helper-commands.ts';
import { isVersion } from '../version.ts';

export interface ProxmoxConfig {
	urls: URL[];
	tokenId: string;
	tokenSecret: string;
	ca: string | undefined;
}

export interface HelperConfig {
	/** Address of the helper on each host, by name of the host */
	urls: Map<string, URL>;
	/** Token of the helper on each host. Up to v1.2.1 all hosts had the same one. */
	tokens: Map<string, string>;
	ca: string | undefined;
}

export interface Config {
	demo: boolean;
	databasePath: string;
	/** null in demo mode, so that a real token is never even read there */
	proxmox: ProxmoxConfig | null;
	/** null in demo mode and as long as no helper is installed */
	helper: HelperConfig | null;
	/** VMID of the guest this app runs in. null if it runs outside of the cluster. */
	ownVmid: number | null;
	/** Certificate of the own CA, offered for download. null if there is none. */
	appCaFile: string | null;
	release: Release | null;
	/** Whether messages really leave. The demo only shows them, unless DEMO_NTFY=1. */
	sendsMessages: boolean;
	/** Address of the service that passes messages on to the iPhone app. null if there is none. */
	relay: string | null;
}

/** The release this app was installed from */
export interface Release {
	version: string;
	/** Checksum of the helper that belongs to it */
	helperBuild: string;
	/** Public key that the files of the release are signed with */
	key: string;
}

/**
 * The relay of the people who have published the iPhone app, see docs/entwicklung.md. It is not secret, the key from Apple on it is.
 * It only hears from this server once somebody has turned on the messages in the app.
 */
const RELAY = 'https://push.undryx.com';

export const DEMO_OWN_VMID = 100;
export const DEMO_RELEASE: Release = { version: '1.0.0', helperBuild: 'demo', key: `MCowBQYDK2VwAyEA${'Demo'.repeat(10)}Dem=` };

/** All of these files lie next to the app in every release. null while developing. */
export function readRelease(dir = process.cwd()): Release | null {
	try {
		const version = readFileSync(resolve(dir, 'VERSION'), 'utf8').trim();
		const helperBuild = readFileSync(resolve(dir, 'helper.sha256'), 'utf8').trim();
		const key = /^[^#\s].*$/m.exec(readFileSync(resolve(dir, 'container/release-key.txt'), 'utf8'))?.[0] ?? '';
		return isVersion(version) && /^[0-9a-f]{64}$/.test(helperBuild) && isReleaseKey(key) ? { version, helperBuild, key } : null;
	} catch {
		return null;
	}
}

type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
	const value = env[name]?.trim();
	if (!value) throw new Error(`Einstellung ${name} fehlt. Siehe docs/installation.md.`);
	return value;
}

function parseUrls(raw: string): URL[] {
	return raw
		.split(',')
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => {
			if (!URL.canParse(part)) throw new Error(`PVE_URLS enthält eine ungültige Adresse: ${part}`);
			const url = new URL(part);
			if (url.protocol !== 'https:') throw new Error(`PVE_URLS: ${url.host} muss https nutzen.`);
			if (url.username || url.password) {
				throw new Error('PVE_URLS darf keine Zugangsdaten enthalten.');
			}
			return url;
		});
}

function readSecret(env: Env): string {
	const file = env.PVE_TOKEN_SECRET_FILE?.trim();
	const secret = file ? readFileSync(file, 'utf8').trim() : required(env, 'PVE_TOKEN_SECRET');
	// Never echo the value here: this message ends up in the log.
	if (!/^[0-9a-f-]{36}$/i.test(secret)) throw new Error('PVE_TOKEN_SECRET hat ein falsches Format.');
	return secret;
}

/** HELPER_TOKENS is "pve-1=<token>,pve-2=<token>". Hosts without an entry use the shared one in HELPER_TOKEN. */
function readHelperTokens(env: Env, hosts: string[]): Map<string, string> {
	// Never echo a value here: these messages end up in the log.
	const check = (token: string, name: string) => {
		if (!/^[0-9a-f]{64}$/.test(token)) throw new Error(`${name} hat ein falsches Format.`);
		return token;
	};
	const own = new Map<string, string>();
	for (const part of (env.HELPER_TOKENS ?? '').split(',').map((entry) => entry.trim()).filter(Boolean)) {
		const at = part.indexOf('=');
		own.set(part.slice(0, Math.max(at, 0)), check(part.slice(at + 1), 'HELPER_TOKENS'));
	}
	const shared = () => {
		const file = env.HELPER_TOKEN_FILE?.trim();
		return check(file ? readFileSync(file, 'utf8').trim() : required(env, 'HELPER_TOKEN'), 'HELPER_TOKEN');
	};
	return new Map(hosts.map((name) => [name, own.get(name) ?? shared()]));
}

/** "pve-1=https://192.168.1.11:8010,pve-2=https://192.168.1.12:8010" */
function parseHelper(env: Env, ca: string | undefined): HelperConfig | null {
	const raw = env.HELPERS?.trim();
	if (!raw) return null;
	const urls = new Map<string, URL>();
	for (const part of raw.split(',').map((entry) => entry.trim()).filter(Boolean)) {
		const [, name, address] = /^([A-Za-z0-9-]+)=(\S+)$/.exec(part) ?? [];
		const url = address && URL.canParse(address) ? new URL(address) : null;
		if (!name || url?.protocol !== 'https:' || url.username || url.password) {
			throw new Error('HELPERS muss so aussehen: pve-1=https://192.168.1.11:8010,pve-2=https://…');
		}
		urls.set(name, url);
	}
	const tokens = readHelperTokens(env, [...urls.keys()]);
	const caFile = env.HELPER_CA_FILE?.trim();
	return { urls, tokens, ca: caFile ? readFileSync(caFile, 'utf8') : ca };
}

function parseRelay(env: Env): string | null {
	const raw = env.PUSH_RELAY?.trim() || RELAY;
	if (!raw) return null;
	const url = URL.canParse(raw) ? new URL(raw) : null;
	if (url?.protocol !== 'https:' || url.username || url.password) throw new Error('PUSH_RELAY muss so aussehen: https://push.example.org');
	return url.origin;
}

/** Must be answered, because a forgotten value would switch off the protection silently. */
function parseOwnVmid(raw: string): number | null {
	if (raw === 'keine') return null;
	if (!/^[1-9]\d{2,8}$/.test(raw)) {
		throw new Error('OWN_VMID muss die VMID des App-Containers sein, oder "keine".');
	}
	return Number(raw);
}

export function loadConfig(env: Env): Config {
	const demo = env.DEMO === '1';
	const dataDir = env.DATA_DIR?.trim() || 'data';
	const databasePath = resolve(dataDir, demo ? 'demo.db' : 'app.db');
	if (demo) return { demo, databasePath, proxmox: null, helper: null, ownVmid: DEMO_OWN_VMID, appCaFile: null, release: DEMO_RELEASE, sendsMessages: env.DEMO_NTFY === '1', relay: parseRelay(env) };

	const urls = parseUrls(required(env, 'PVE_URLS'));
	if (urls.length === 0) throw new Error('PVE_URLS ist leer.');
	const tokenId = required(env, 'PVE_TOKEN_ID');
	if (!/^[^\s@!=]+@[^\s@!=]+![^\s@!=]+$/.test(tokenId)) {
		throw new Error('PVE_TOKEN_ID muss so aussehen: nutzer@pve!name');
	}
	const caFile = env.PVE_CA_FILE?.trim();
	const ca = caFile ? readFileSync(caFile, 'utf8') : undefined;
	return {
		demo,
		databasePath,
		ownVmid: parseOwnVmid(required(env, 'OWN_VMID')),
		proxmox: {
			urls,
			tokenId,
			tokenSecret: readSecret(env),
			ca
		},
		helper: parseHelper(env, ca),
		appCaFile: env.APP_CA_FILE?.trim() || null,
		release: readRelease(),
		sendsMessages: true,
		relay: parseRelay(env)
	};
}

let current: Config | undefined;

export function getConfig(): Config {
	current ??= loadConfig(process.env);
	return current;
}
