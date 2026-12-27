import { sortPrivileges } from './agent-rights.ts';
import { byBackupUrgency, backupText } from './backups.ts';
import { t } from './i18n/index.ts';
import { byDanger as byHoleDanger, closedHoles, packageCount } from './security.ts';
import type { BackupInfo, ClosedHole, HelperHost, HostUpdate, OsInfo, SecurityInfo, Service } from './types.ts';
import { noOsReason } from './updates.ts';

/** Everything the report is made of. No addresses: someone may pass it on. */
export interface ReportInput {
	services: Service[];
	/** By VMID. null: the user has not switched on the expert view, so nobody was asked. */
	security: Record<number, SecurityInfo> | null;
	hostUpdates: HostUpdate[];
	own: { os: OsInfo | null; security: SecurityInfo | null };
	backups: Record<number, BackupInfo>;
	unreadableHosts: string[];
	helpers: Pick<HelperHost, 'name' | 'state'>[];
	/** Version of the app, and the newest one if it is newer. null if it was not installed from a release. */
	version: { now: string; newer: string | null } | null;
	secondFactor: boolean;
	/** null: could not be asked */
	privileges: string[] | null;
}

export interface Finding {
	id: string;
	tone: 'bad' | 'warn';
	title: string;
	text: string;
}
/** A container or host with waiting packages */
export interface SystemRow {
	id: string;
	name: string;
	kind: 'container' | 'own' | 'host';
	os: string;
	packages: number;
	securityPackages: number;
	/** null: not asked, or no answer */
	holes: { count: number; best: number | null; exploited: number; /** Packages for which it is unknown */ unknown: number } | null;
	checking: boolean;
}
/** One hole, however many systems have it */
export interface HoleRow extends ClosedHole {
	/** What has to be updated, for example "openssl" */
	packages: string[];
	systems: string[];
}
export interface OwnLine {
	id: string;
	tone: 'good' | 'warn' | 'unknown';
	label: string;
	value: string;
}
export interface Report {
	findings: Finding[];
	systems: SystemRow[];
	/** Systems where nothing waits */
	current: string[];
	apps: { vmid: number; name: string; from: string; to: string }[];
	/** Different holes that the waiting updates close, on all systems together, the most dangerous first. null: not asked. */
	holes: HoleRow[] | null;
	/** How far `holes` can be trusted. An empty list means "none" only if it is `known`. */
	holesState: 'off' | 'checking' | 'unavailable' | 'partly' | 'known';
	/** Whether the list of exploited holes could be asked */
	exploitedKnown: boolean;
	backups: { good: number; wanted: number; troubled: { vmid: number; name: string; tone: 'bad' | 'warn'; text: string }[]; exempt: string[] };
	own: OwnLine[];
	/** What the app cannot say. Whole sentences. */
	unknown: string[];
	/** Some answers are still on their way */
	checking: boolean;
}

const names = (list: string[]) => list.join(', ');

function toRow(row: Pick<SystemRow, 'id' | 'name' | 'kind'>, os: { name: string; packages: number; security: number }, info: SecurityInfo | null | undefined): SystemRow {
	const holes = info?.state === 'ready' ? closedHoles(info) : [];
	const scores = holes.flatMap((hole) => hole.score ?? []);
	return {
		...row,
		os: os.name,
		packages: os.packages,
		securityPackages: os.security,
		checking: info?.state === 'checking',
		holes:
			info?.state === 'ready'
				? {
						count: holes.length,
						best: scores.length > 0 ? Math.max(...scores) : null,
						exploited: holes.filter((hole) => hole.exploited).length,
						unknown: packageCount(info.changes.filter((change) => change.holes === null)) + info.missing
					}
				: null
	};
}

/** The most dangerous first */
const byDanger = (a: SystemRow, b: SystemRow) =>
	(b.holes?.exploited ?? 0) - (a.holes?.exploited ?? 0) ||
	(b.holes?.best ?? -1) - (a.holes?.best ?? -1) ||
	b.securityPackages - a.securityPackages ||
	a.name.localeCompare(b.name, 'en', { numeric: true });

/** The same hole is often open in several containers, but it is one hole. */
function mergeHoles(answers: { name: string; info: SecurityInfo | null | undefined }[]): HoleRow[] {
	const rows = new Map<string, HoleRow>();
	const add = (list: string[], entry: string) => list.includes(entry) || list.push(entry);
	for (const { name, info } of answers) {
		if (info?.state !== 'ready') continue;
		for (const { title, holes } of info.changes) {
			for (const hole of holes ?? []) {
				const row = rows.get(hole.id) ?? { ...hole, packages: [], systems: [] };
				// Debian and Ubuntu may rate it differently. The higher score counts.
				if (hole.score !== null) row.score = Math.max(row.score ?? 0, hole.score);
				row.exploited ||= hole.exploited;
				add(row.packages, title);
				add(row.systems, name);
				rows.set(hole.id, row);
			}
		}
	}
	return [...rows.values()].sort(byHoleDanger);
}

export function buildReport(input: ReportInput): Report {
	const text = t().report;
	const { services, security, hostUpdates, own, helpers, version } = input;
	const ownService = services.find((service) => service.isOwn);
	const ownName = ownService?.title ?? 'ProxmoxManager';

	const systems = [
		...services.flatMap(({ vmid, title, os, isOwn }) => (os?.state === 'available' && !isOwn ? [toRow({ id: `s-${vmid}`, name: title, kind: 'container' }, os, security?.[vmid])] : [])),
		...(own.os?.state === 'available' ? [toRow({ id: 'own', name: ownName, kind: 'own' }, own.os, own.security)] : []),
		...hostUpdates.flatMap(({ name, os, security: info }) => (os.state === 'available' ? [toRow({ id: `h-${name}`, name, kind: 'host' }, os, info)] : []))
	].sort(byDanger);
	const current = [
		...services.flatMap(({ title, os, isOwn }) => (os?.state === 'current' && !isOwn ? [title] : [])),
		...(own.os?.state === 'current' ? [ownName] : []),
		...hostUpdates.flatMap(({ name, os }) => (os.state === 'current' ? [name] : []))
	];

	const answers = [
		...hostUpdates.map(({ name, security: info }) => ({ name, info })),
		...services.map(({ vmid, title }) => ({ name: title, info: security?.[vmid] })),
		{ name: ownName, info: own.security }
	];
	const holes = security === null ? null : mergeHoles(answers);
	const asked = answers.flatMap(({ info }) => info ?? []);
	const unreachable = asked.some((info) => info.state === 'failed' || info.state === 'outdated' || (info.state === 'ready' && info.offline));
	const exploitedKnown = asked.every((info) => info.state !== 'ready' || info.exploitedKnown);
	const holesState: Report['holesState'] =
		security === null ? 'off'
		: asked.some((info) => info.state === 'checking') ? 'checking'
		: unreachable ? 'unavailable'
		: systems.some((row) => row.holes === null || row.holes.unknown > 0) ? 'partly'
		: 'known';

	const withBackup = services
		.flatMap((service) => {
			const info = input.backups[service.vmid];
			return info ? [{ service, info }] : [];
		})
		.sort((a, b) => byBackupUrgency(a.info, b.info));
	const wanted = withBackup.filter(({ info }) => !info.exempt);
	const troubled = wanted.flatMap(({ service, info }) =>
		info.tone === 'bad' || info.tone === 'warn' ? [{ vmid: service.vmid, name: service.title, tone: info.tone, text: backupText(info) }] : []
	);

	const attacked = systems.filter((row) => (row.holes?.exploited ?? 0) > 0);
	const secure = systems.filter((row) => row.securityPackages > 0 && !attacked.includes(row));
	const agents = (...states: HelperHost['state'][]) => helpers.filter(({ state }) => states.includes(state)).map(({ name }) => name);
	const [outdated, missing, broken] = [agents('outdated'), agents('missing'), agents('problem')];
	const restart = hostUpdates.filter((host) => host.restart).map(({ name }) => name);
	const more = input.privileges ? sortPrivileges(input.privileges).more : [];
	const ask = text.findings;
	const findings: Finding[] = [
		attacked.length > 0 && { id: 'exploited', tone: 'bad' as const, title: ask.exploited.title(attacked.length), text: ask.exploited.text(names(attacked.map(({ name }) => name))) },
		troubled.some(({ tone }) => tone === 'bad') && { id: 'backup-bad', tone: 'bad' as const, title: ask.backupBad(troubled.filter(({ tone }) => tone === 'bad').length), text: names(troubled.filter(({ tone }) => tone === 'bad').map(({ name }) => name)) },
		secure.length > 0 && { id: 'security', tone: 'warn' as const, title: ask.security.title(secure.length, attacked.length > 0), text: names(secure.map(({ name }) => name)) },
		restart.length > 0 && { id: 'restart', tone: 'warn' as const, title: ask.restart.title(names(restart)), text: ask.restart.text },
		outdated.length > 0 && { id: 'agent', tone: 'warn' as const, title: ask.agentOld.title(names(outdated)), text: ask.agentOld.text },
		broken.length > 0 && { id: 'agent-problem', tone: 'warn' as const, title: ask.agentProblem.title(names(broken)), text: ask.agentProblem.text },
		missing.length > 0 && { id: 'agent-missing', tone: 'warn' as const, title: ask.agentMissing.title(names(missing)), text: ask.agentMissing.text },
		troubled.some(({ tone }) => tone === 'warn') && { id: 'backup-warn', tone: 'warn' as const, title: ask.backupOld(troubled.filter(({ tone }) => tone === 'warn').length), text: names(troubled.filter(({ tone }) => tone === 'warn').map(({ name }) => name)) },
		version?.newer && { id: 'version', tone: 'warn' as const, title: ask.version.title(version.newer), text: ask.version.text },
		!input.secondFactor && { id: 'factor', tone: 'warn' as const, title: ask.factor.title, text: ask.factor.text },
		more.length > 0 && { id: 'key', tone: 'warn' as const, title: ask.key.title, text: ask.key.text(names(more)) }
	].filter((entry) => entry !== false && entry !== '' && entry != null);

	const lines = text.own;
	const agentLines = helpers.map(({ name, state }): OwnLine => ({
		id: `agent-${name}`,
		tone: state === 'current' ? 'good' : state === 'outdated' || state === 'missing' || state === 'problem' ? 'warn' : 'unknown',
		label: lines.agent(name),
		value: lines.agentStates[state]
	}));
	const ownLines: OwnLine[] = [
		version ? { id: 'version', tone: version.newer ? 'warn' : 'good', label: lines.version, value: version.newer ? lines.newer(version.now, version.newer) : lines.newest(version.now) } : { id: 'version', tone: 'unknown', label: lines.version, value: t().general.unknown },
		{ id: 'factor', tone: input.secondFactor ? 'good' : 'warn', label: lines.signIn, value: input.secondFactor ? lines.factorOn : lines.factorOff },
		{ id: 'key', tone: input.privileges === null ? 'unknown' : more.length > 0 ? 'warn' : 'good', label: lines.key, value: input.privileges === null ? t().general.unknown : more.length > 0 ? lines.keyMore : lines.keyFits },
		...agentLines
	];

	const vms = services.filter((service) => service.type !== 'lxc').map(({ title }) => title);
	const others = services.filter((service) => service.type === 'lxc' && !service.isOwn && noOsReason(service) !== null).map(({ title }) => title);
	const silent = [
		...services.flatMap(({ title, os, isOwn }) => (os?.state === 'unknown' && !isOwn ? [title] : [])),
		...(own.os === null || own.os.state === 'unknown' ? [ownName] : []),
		...hostUpdates.flatMap(({ name, os }) => (os.state === 'unknown' || os.state === 'outdated' ? [name] : []))
	];
	const noAnswer = systems.filter((row) => security !== null && !row.checking && (row.holes === null || row.holes.unknown > 0)).map(({ name }) => name);
	const backupUnclear = wanted.filter(({ info }) => info.tone === 'unknown').map(({ service }) => service.title);
	const gaps = text.unknown;
	const unknown = [
		security === null && gaps.expertOff,
		silent.length > 0 && gaps.systems(names(silent)),
		vms.length > 0 && gaps.vms(names(vms)),
		others.length > 0 && gaps.others(names(others)),
		noAnswer.length > 0 && gaps.holes(names(noAnswer)),
		holesState === 'unavailable' && gaps.offline,
		!exploitedKnown && gaps.exploited,
		backupUnclear.length > 0 && gaps.backups(names(backupUnclear)),
		input.unreadableHosts.length > 0 && gaps.logs(names(input.unreadableHosts)),
		...gaps.always
	].filter((entry) => entry !== false);

	return {
		findings,
		systems,
		current,
		apps: services.flatMap(({ vmid, title, update }) => (update?.state === 'available' ? [{ vmid, name: title, from: update.installed, to: update.latest }] : [])),
		holes,
		holesState,
		exploitedKnown,
		backups: { good: wanted.filter(({ info }) => info.tone === 'good').length, wanted: wanted.length, troubled, exempt: withBackup.filter(({ info }) => info.exempt).map(({ service }) => service.title) },
		own: ownLines,
		unknown,
		checking: answers.some(({ info }) => info?.state === 'checking') || services.some(({ os }) => os?.state === 'checking') || own.os?.state === 'checking' || hostUpdates.some(({ os }) => os.state === 'checking')
	};
}
