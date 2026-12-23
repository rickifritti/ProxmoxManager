import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface ProxmoxConfig {
	urls: URL[];
	tokenId: string;
	tokenSecret: string;
	ca: string | undefined;
}

export interface HelperConfig {
	/** Address of the helper on each host, by name of the host */
	urls: Map<string, URL>;
	token: string;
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
}

/** The release this app was installed from */
export interface Release {
	version: string;
	/** Checksum of the helper that belongs to it */
	helperBuild: string;
}

export const DEMO_OWN_VMID = 100;
/** Made up, so the demo has something to show */
export const DEMO_HELPER_TOKEN = 'de'.repeat(32);
export const DEMO_RELEASE: Release = { version: '1.0.0', helperBuild: 'demo' };

/** Both files lie next to the app in every release. null while developing. */
export function readRelease(dir = process.cwd()): Release | null {
	try {
		const version = readFileSync(resolve(dir, 'VERSION'), 'utf8').trim();
		const helperBuild = readFileSync(resolve(dir, 'helper.sha256'), 'utf8').trim();
		return /^\d+\.\d+\.\d+$/.test(version) && /^[0-9a-f]{64}$/.test(helperBuild) ? { version, helperBuild } : null;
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
	const file = env.HELPER_TOKEN_FILE?.trim();
	const token = file ? readFileSync(file, 'utf8').trim() : required(env, 'HELPER_TOKEN');
	// Never echo the value here: this message ends up in the log.
	if (!/^[0-9a-f]{64}$/.test(token)) throw new Error('HELPER_TOKEN hat ein falsches Format.');
	const caFile = env.HELPER_CA_FILE?.trim();
	return { urls, token, ca: caFile ? readFileSync(caFile, 'utf8') : ca };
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
	if (demo) return { demo, databasePath, proxmox: null, helper: null, ownVmid: DEMO_OWN_VMID, appCaFile: null, release: DEMO_RELEASE, sendsMessages: env.DEMO_NTFY === '1' };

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
		sendsMessages: true
	};
}

let current: Config | undefined;

export function getConfig(): Config {
	current ??= loadConfig(process.env);
	return current;
}
