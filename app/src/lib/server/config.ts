import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface ProxmoxConfig {
	urls: URL[];
	tokenId: string;
	tokenSecret: string;
	ca: string | undefined;
}

export interface Config {
	demo: boolean;
	databasePath: string;
	/** null in demo mode, so that a real token is never even read there */
	proxmox: ProxmoxConfig | null;
	/** VMID of the guest this app runs in. null if it runs outside of the cluster. */
	ownVmid: number | null;
}

export const DEMO_OWN_VMID = 100;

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
	if (demo) return { demo, databasePath, proxmox: null, ownVmid: DEMO_OWN_VMID };

	const urls = parseUrls(required(env, 'PVE_URLS'));
	if (urls.length === 0) throw new Error('PVE_URLS ist leer.');
	const tokenId = required(env, 'PVE_TOKEN_ID');
	if (!/^[^\s@!=]+@[^\s@!=]+![^\s@!=]+$/.test(tokenId)) {
		throw new Error('PVE_TOKEN_ID muss so aussehen: nutzer@pve!name');
	}
	const caFile = env.PVE_CA_FILE?.trim();
	return {
		demo,
		databasePath,
		ownVmid: parseOwnVmid(required(env, 'OWN_VMID')),
		proxmox: {
			urls,
			tokenId,
			tokenSecret: readSecret(env),
			ca: caFile ? readFileSync(caFile, 'utf8') : undefined
		}
	};
}

let current: Config | undefined;

export function getConfig(): Config {
	current ??= loadConfig(process.env);
	return current;
}
