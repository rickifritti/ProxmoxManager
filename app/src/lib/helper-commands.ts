import type { HelperHost } from './types.ts';

/** Fixed in helper/deploy/install.sh */
const PORT = 8010;
const DIR = '/root/proxmoxmanager-helper';
const TOKEN = '/etc/proxmoxmanager-helper/token';
const ENV = '/etc/proxmoxmanager/env';
const RELEASES = 'https://github.com/rickifritti/ProxmoxManager/releases';

export const isIpv4 = (value: string) => {
	const parts = value.split('.');
	return parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
};
const isVmid = (value: string) => value === 'keine' || /^[1-9]\d{2,8}$/.test(value);
const isNode = (value: string) => /^[A-Za-z0-9-]+$/.test(value);

export interface CommandInput {
	host: string;
	hostIp: string;
	appIp: string;
	ownVmid: string;
	/** Release of the app. null: not known, so the newest helper is taken. */
	version: string | null;
}

export interface CommandStep {
	/** Where to paste it: the shell of the host or the console of the app */
	where: 'host' | 'app';
	title: string;
	hint: string | null;
	command: string;
}

/**
 * What is still wrong with the values. null: they are fine.
 * They end up in a root shell, so nothing but plain addresses and numbers gets through.
 */
export function inputProblem({ host, hostIp, appIp, ownVmid }: CommandInput): string | null {
	if (!isNode(host)) return 'Der Name des Hosts enthält unerwartete Zeichen.';
	if (!isIpv4(appIp)) return 'Trage oben die IP von ProxmoxManager ein, zum Beispiel 192.168.1.50.';
	if (!isVmid(ownVmid)) return 'Trage oben die VMID von ProxmoxManager ein, zum Beispiel 150.';
	if (!isIpv4(hostIp)) return `Trage die IP von ${host} ein, zum Beispiel 192.168.1.11.`;
	return null;
}

const download = (version: string | null) => {
	const path = version && /^\d+\.\d+\.\d+$/.test(version) ? `download/v${version}` : 'latest/download';
	return `mkdir -p ${DIR} &&\ncurl -fsSL ${RELEASES}/${path}/proxmoxmanager-helper.tar.gz | tar -xz -C ${DIR} &&\n`;
};
const install = ({ hostIp, appIp, ownVmid }: CommandInput) => `sh ${DIR}/install.sh ${hostIp} ${appIp} ${ownVmid}`;

/** Installs the helper over the old one. Its token stays. Throws if inputProblem finds something. */
export function updateCommand(input: CommandInput): string {
	check(input);
	return download(input.version) + install(input);
}

/** All steps for a host without a helper. `tokenFrom` is the address of a host that already has one. */
export function setupSteps(input: CommandInput, tokenFrom: string | null): CommandStep[] {
	check(input);
	const entry = `${input.host}=https://${input.hostIp}:${PORT}`;
	if (tokenFrom) {
		if (!isIpv4(tokenFrom)) throw new Error('Ungültige Adresse');
		return [
			{
				where: 'host',
				title: 'Helfer installieren',
				hint: `Den Token holt der Befehl von ${tokenFrom}. Bei „Are you sure you want to continue connecting“ tippe „yes“. Fragt er nach einem Passwort, ist das Root-Passwort von ${tokenFrom} gemeint.`,
				command: `${download(input.version)}scp root@${tokenFrom}:${TOKEN} ${DIR}/token &&\n${install(input)} &&\nrm ${DIR}/token`
			},
			{
				where: 'app',
				title: 'Host in ProxmoxManager eintragen',
				hint: null,
				command: `sed -i 's|^HELPERS=.*|&,${entry}|' ${ENV} &&\nsystemctl restart proxmoxmanager`
			}
		];
	}
	return [
		{ where: 'host', title: 'Helfer installieren', hint: null, command: download(input.version) + install(input) },
		{ where: 'host', title: 'Token anzeigen und kopieren', hint: 'Er ist geheim. Du brauchst ihn nur für den nächsten Schritt.', command: `cat ${TOKEN}; echo` },
		{
			where: 'app',
			title: 'Host in ProxmoxManager eintragen',
			hint: 'Der Befehl fragt nach dem Token. Füge ihn dort ein und drücke Enter.',
			// The token is checked first, because the app does not start with a wrong one.
			command: `read -rp 'Token: ' TOKEN &&\nif printf '%s' "$TOKEN" | grep -Eqx '[0-9a-f]{64}'; then\nsed -i '/^#* *HELPERS=/d; /^#* *HELPER_TOKEN=/d' ${ENV} &&\nprintf '\\nHELPERS=%s\\nHELPER_TOKEN=%s\\n' '${entry}' "$TOKEN" >> ${ENV} &&\nsystemctl restart proxmoxmanager\nelse echo 'Das ist nicht der Token. Es wurde nichts geändert.'; fi`
		}
	];
}

function check(input: CommandInput) {
	const problem = inputProblem(input);
	if (problem) throw new Error(problem);
}

export const helperStateText: Record<HelperHost['state'], string> = {
	current: 'Aktuell',
	outdated: 'Update nötig',
	missing: 'Nicht eingerichtet',
	problem: 'Problem',
	offline: 'Host ist offline',
	checking: 'Wird geprüft …',
	unknown: 'Verbunden, Stand unbekannt'
};
