import { language, t } from './i18n/index.ts';

/** Fixed in helper/deploy/install.sh */
const PORT = 8010;
const DIR = '/root/proxmoxmanager-helper';
const PACKAGE = 'proxmoxmanager-helper.tar.gz';
const TOKEN = '/etc/proxmoxmanager-helper/token';
const ENV = '/etc/proxmoxmanager/env';
const RELEASES = 'https://github.com/rickifritti/ProxmoxManager/releases';

export const isIpv4 = (value: string) => {
	const parts = value.split('.');
	return parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
};
/** What the installer calls a missing VMID, in every language */
const NO_VMID = 'keine';
/** The user types it in their own language. */
export const readVmid = (typed: string): string => (typed.toLowerCase() === t().agent.noVmid ? NO_VMID : typed);
const isVmid = (value: string) => value === NO_VMID || /^[1-9]\d{2,8}$/.test(value);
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
	/** Another way to do the same, if this one does not work */
	other?: CommandStep;
}

/**
 * What is still wrong with the values. null: they are fine.
 * They end up in a root shell, so nothing but plain addresses and numbers gets through.
 */
export function inputProblem({ host, hostIp, appIp, ownVmid }: CommandInput): string | null {
	const { wrong } = t().agent;
	if (!isNode(host)) return wrong.host;
	if (!isIpv4(appIp)) return wrong.appIp;
	if (!isVmid(ownVmid)) return wrong.vmid;
	if (!isIpv4(hostIp)) return wrong.hostIp(host);
	return null;
}

const download = (version: string | null) => {
	const path = version && /^\d+\.\d+\.\d+$/.test(version) ? `download/v${version}` : 'latest/download';
	const file = `${RELEASES}/${path}/${PACKAGE}`;
	// Unpacked only if the checksum is right. In brackets, so that the shell stays in its folder.
	return `mkdir -p ${DIR} &&\n(cd ${DIR} &&\ncurl -fsSL --fail-early -O ${file} -O ${file}.sha256 &&\nsha256sum -c ${PACKAGE}.sha256 &&\ntar -xzf ${PACKAGE}) &&\n`;
};
const install = ({ hostIp, appIp, ownVmid }: CommandInput) => `APP_LANGUAGE=${language()} sh ${DIR}/install.sh ${hostIp} ${appIp} ${ownVmid}`;

/** Installs the helper over the old one. Its token stays. Throws if inputProblem finds something. */
export function updateCommand(input: CommandInput): string {
	check(input);
	return download(input.version) + install(input);
}

const isToken = `printf '%s' "$TOKEN" | grep -Eqx '[0-9a-f]{64}'`;
/** One word for the shell, whatever is in it */
const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;
const wrongToken = () => `echo ${quote(t().agent.steps.wrongToken)}`;

/** Installs the helper and asks for the token that the app uses. */
export function installWithPastedToken(input: CommandInput): CommandStep {
	check(input);
	return {
		where: 'host',
		title: t().agent.steps.install,
		hint: t().agent.steps.installAsks,
		command: `${download(input.version)}read -rp 'Token: ' TOKEN &&\nif ${isToken}; then\n(umask 077; printf '%s' "$TOKEN" > ${DIR}/token) &&\n${install(input)}\nrm -f ${DIR}/token\nelse ${wrongToken()}; fi`
	};
}

/**
 * Installs the helper with the token that the app already uses, also if the host has lost it or made a new one.
 * `tokenFrom` is the address of a host whose helper works.
 */
export function installWithToken(input: CommandInput, tokenFrom: string | null): CommandStep {
	check(input);
	if (!tokenFrom) return installWithPastedToken(input);
	if (!isIpv4(tokenFrom)) throw new Error('Invalid address');
	return {
		where: 'host',
		title: t().agent.steps.install,
		hint: t().agent.steps.installFetches(tokenFrom),
		command: `${download(input.version)}scp root@${tokenFrom}:${TOKEN} ${DIR}/token &&\n${install(input)} &&\nrm ${DIR}/token`,
		other: installWithPastedToken(input)
	};
}

/** All steps for a host without a helper. `first`: no host has one yet, so this one makes the token. */
export function setupSteps(input: CommandInput, tokenFrom: string | null, first: boolean): CommandStep[] {
	check(input);
	const entry = `${input.host}=https://${input.hostIp}:${PORT}`;
	if (!first) {
		return [
			installWithToken(input, tokenFrom),
			{
				where: 'app',
				title: t().agent.steps.register,
				hint: null,
				command: `sed -i 's|^HELPERS=.*|&,${entry}|' ${ENV} &&\nsystemctl restart proxmoxmanager`
			}
		];
	}
	return [
		{ where: 'host', title: t().agent.steps.install, hint: null, command: updateCommand(input) },
		{ where: 'host', title: t().agent.steps.showToken, hint: t().agent.steps.showTokenHint, command: `cat ${TOKEN}; echo` },
		{
			where: 'app',
			title: t().agent.steps.register,
			hint: t().agent.steps.registerAsks,
			// The token is checked first, because the app does not start with a wrong one.
			command: `read -rp 'Token: ' TOKEN &&\nif ${isToken}; then\nsed -i '/^#* *HELPERS=/d; /^#* *HELPER_TOKEN=/d' ${ENV} &&\nprintf '\\nHELPERS=%s\\nHELPER_TOKEN=%s\\n' '${entry}' "$TOKEN" >> ${ENV} &&\nsystemctl restart proxmoxmanager\nelse ${wrongToken()}; fi`
		}
	];
}

function check(input: CommandInput) {
	const problem = inputProblem(input);
	if (problem) throw new Error(problem);
}
