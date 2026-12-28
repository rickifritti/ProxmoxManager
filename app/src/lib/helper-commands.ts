import { language, t } from './i18n/index.ts';
import { isVersion } from './version.ts';

const DIR = '/root/proxmoxmanager-helper';
const PACKAGE = 'proxmoxmanager-helper.tar.gz';
const TOKEN = '/etc/proxmoxmanager-helper/token';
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
/** An Ed25519 key, always with the same beginning */
export const isReleaseKey = (value: string) => /^MCowBQYDK2VwAyEA[A-Za-z0-9+/]{43}=$/.test(value);
const isNode = (value: string) => /^[A-Za-z0-9-]+$/.test(value);

export interface CommandInput {
	host: string;
	hostIp: string;
	appIp: string;
	ownVmid: string;
	/** Release of the app and the key it is signed with. null: built by hand, so the newest helper is taken. */
	release: { version: string; key: string } | null;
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
	const { wrong } = t().agent;
	if (!isNode(host)) return wrong.host;
	if (!isIpv4(appIp)) return wrong.appIp;
	if (!isVmid(ownVmid)) return wrong.vmid;
	if (!isIpv4(hostIp)) return wrong.hostIp(host);
	return null;
}

/** Loads, checks and unpacks. In brackets, so that the shell stays in its folder. */
function download(release: CommandInput['release']): string {
	const steps = (lines: string[]) => `mkdir -p ${DIR} &&\n(cd ${DIR} &&\n${lines.join(' &&\n')}) &&\n`;
	const load = (folder: string, ...names: string[]) => `curl -fsSL --fail-early ${names.map((name) => `-O ${RELEASES}/${folder}/${name}`).join(' ')}`;
	const unpack = `tar -xzf ${PACKAGE}`;
	if (!release) return steps([load('latest/download', PACKAGE, `${PACKAGE}.sha256`), `sha256sum -c ${PACKAGE}.sha256`, unpack]);
	const { version, key } = release;
	if (!isVersion(version) || !isReleaseKey(key)) throw new Error('Not a release');
	return steps([
		load(`download/v${version}`, PACKAGE, 'SHA256SUMS', 'SHA256SUMS.sig'),
		`echo ${key} | base64 -d > release-key.der`,
		'openssl pkeyutl -verify -pubin -keyform DER -inkey release-key.der -rawin -in SHA256SUMS -sigfile SHA256SUMS.sig',
		`grep -x 'ProxmoxManager ${version}' SHA256SUMS`,
		`grep ' ${PACKAGE}$' SHA256SUMS > ${PACKAGE}.sha256`,
		`sha256sum -c ${PACKAGE}.sha256`,
		unpack
	]);
}
const install = ({ hostIp, appIp, ownVmid }: CommandInput) => `APP_LANGUAGE=${language()} sh ${DIR}/install.sh ${hostIp} ${appIp} ${ownVmid}`;

/** Installs the helper over the old one. Its token stays. Throws if inputProblem finds something. */
export function updateCommand(input: CommandInput): string {
	check(input);
	return download(input.release) + install(input);
}

/** Shown last, so that it is easy to find. */
const showToken = `cat ${TOKEN} && echo`;

/** deploy/container/agent.sh asks for the token, checks it and restarts the app. */
const register = ({ host, hostIp }: CommandInput): CommandStep => ({
	where: 'app',
	title: t().agent.steps.register,
	hint: t().agent.steps.registerAsks,
	command: `proxmoxmanager-agent ${host} ${hostIp}`
});

/** For a host without a helper, or whose token the app does not know. Each helper makes its own token and keeps it. */
export function setupSteps(input: CommandInput): CommandStep[] {
	return [
		{ where: 'host', title: t().agent.steps.install, hint: t().agent.steps.showsToken, command: `${updateCommand(input)} &&\n${showToken}` },
		register(input)
	];
}

/** A new token for a host that already works. The installer takes the file next to it, but not while an update is running. */
export function renewSteps(input: CommandInput): CommandStep[] {
	check(input);
	const create = `(umask 077; od -An -N32 -tx1 /dev/urandom | tr -d ' \\n' > ${DIR}/token) &&\n`;
	return [
		{
			where: 'host',
			title: t().agent.steps.renew,
			hint: t().agent.steps.showsToken,
			command: `${download(input.release)}${create}${install(input)} &&\n${showToken}; rm -f ${DIR}/token`
		},
		register(input)
	];
}

function check(input: CommandInput) {
	const problem = inputProblem(input);
	if (problem) throw new Error(problem);
}
