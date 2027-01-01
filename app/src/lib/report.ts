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
	/** The same for the updates of the apps themselves */
	appSecurity: Record<number, SecurityInfo> | null;
	hostUpdates: HostUpdate[];
	own: { os: OsInfo | null; security: SecurityInfo | null };
	backups: Record<number, BackupInfo>;
	unreadableHosts: string[];
	helpers: Pick<HelperHost, 'name' | 'state'>[];
	/** Version of the app, and the newest one if it is newer. `checked`: GitHub has answered lately. null if it was not installed from a release. */
	version: { now: string; newer: string | null; checked: boolean } | null;
	secondFactor: boolean;
	/** null: could not be asked */
	privileges: string[] | null;
}

export interface Finding {
	id: string;
	tone: 'bad' | 'warn';
	title: string;
	/** Who is affected */
	systems: string;
	action: string;
	/** CVE IDs */
	refs?: string[];
}
/** One line per area, also for those where nothing is open */
export interface Area {
	id: 'exploited' | 'security' | 'apps' | 'restart' | 'backups' | 'agent' | 'version' | 'factor' | 'key';
	tone: 'good' | 'warn' | 'bad' | 'unknown';
	value: string;
	/** Numbers of the findings, from 1 */
	findings: number[];
}
/** What an update closes */
export interface HoleCount {
	count: number;
	best: number | null;
	exploited: number;
	/** Packages for which it is unknown */
	unknown: number;
	/** Advisories of an app that do not say clearly whether they concern the update */
	unclear: number;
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
	holes: HoleCount | null;
	checking: boolean;
}
/** An app with a waiting update */
export interface AppRow {
	vmid: number;
	name: string;
	from: string;
	to: string;
	/** null: not asked, or no answer */
	holes: HoleCount | null;
	checking: boolean;
}
/** One hole, however many systems have it */
export interface HoleRow extends ClosedHole {
	/** What has to be updated, for example "openssl" */
	packages: string[];
	systems: string[];
}
export interface Report {
	findings: Finding[];
	systems: SystemRow[];
	/** Systems where nothing waits */
	current: string[];
	apps: AppRow[];
	/** Different holes that the waiting updates close, on all systems together, the most dangerous first. null: not asked. */
	holes: HoleRow[] | null;
	/** How far `holes` can be trusted. An empty list means "none" only if it is `known`. */
	holesState: 'off' | 'checking' | 'unavailable' | 'partly' | 'known';
	/** Whether the list of exploited holes could be asked */
	exploitedKnown: boolean;
	backups: { good: number; wanted: number; troubled: { vmid: number; name: string; tone: 'bad' | 'warn'; text: string }[]; new: string[]; exempt: string[] };
	areas: Area[];
	/** What the report is about */
	scope: { hosts: number; containers: number; vms: number };
	/** What the app cannot say. Whole sentences. */
	unknown: string[];
	/** Some answers are still on their way */
	checking: boolean;
}

const names = (list: string[]) => list.join(', ');
/** GitHub is asked once a day. Whoever has not reached it for longer cannot call a version the newest one. */
const VERSION_DAYS = 3;
export const checkedLately = (checkedAt: number | null, now: number): boolean => checkedAt !== null && now - checkedAt < VERSION_DAYS * 86_400;

function countHoles(info: SecurityInfo | null | undefined): HoleCount | null {
	if (info?.state !== 'ready') return null;
	const holes = closedHoles(info);
	const scores = holes.flatMap((hole) => hole.score ?? []);
	return {
		count: holes.length,
		best: scores.length > 0 ? Math.max(...scores) : null,
		exploited: holes.filter((hole) => hole.exploited).length,
		unknown: packageCount(info.changes.filter((change) => change.holes === null)) + info.missing,
		unclear: info.app?.unclear ?? 0
	};
}
/** Whether something is missing in the answer */
const isPartly = (holes: HoleCount | null) => holes === null || holes.unknown > 0 || holes.unclear > 0;

function toRow(row: Pick<SystemRow, 'id' | 'name' | 'kind'>, os: { name: string; packages: number; security: number }, info: SecurityInfo | null | undefined): SystemRow {
	return {
		...row,
		os: os.name,
		packages: os.packages,
		securityPackages: os.security,
		checking: info?.state === 'checking',
		holes: countHoles(info)
	};
}

/** The most dangerous first */
const byHoles = (a: SystemRow | AppRow, b: SystemRow | AppRow) => (b.holes?.exploited ?? 0) - (a.holes?.exploited ?? 0) || (b.holes?.best ?? -1) - (a.holes?.best ?? -1);
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en', { numeric: true });
const byDanger = (a: SystemRow, b: SystemRow) => byHoles(a, b) || b.securityPackages - a.securityPackages || byName(a, b);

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
	const { services, security, appSecurity, hostUpdates, own, helpers, version } = input;
	const ownService = services.find((service) => service.isOwn);
	const ownName = ownService?.title ?? 'Undryx Server';

	const systems = [
		...services.flatMap(({ vmid, title, os, isOwn }) => (os?.state === 'available' && !isOwn ? [toRow({ id: `s-${vmid}`, name: title, kind: 'container' }, os, security?.[vmid])] : [])),
		...(own.os?.state === 'available' ? [toRow({ id: 'own', name: ownName, kind: 'own' }, own.os, own.security)] : []),
		...hostUpdates.flatMap(({ name, os, security: info }) => (os.state === 'available' ? [toRow({ id: `h-${name}`, name, kind: 'host' }, os, info)] : []))
	].sort(byDanger);
	const apps = services
		.flatMap(({ vmid, title, update }): AppRow[] => {
			const info = appSecurity?.[vmid];
			return update?.state === 'available' ? [{ vmid, name: title, from: update.installed, to: update.latest, holes: countHoles(info), checking: info?.state === 'checking' }] : [];
		})
		.sort((a, b) => byHoles(a, b) || byName(a, b));
	const current = [
		...services.flatMap(({ title, os, isOwn }) => (os?.state === 'current' && !isOwn ? [title] : [])),
		...(own.os?.state === 'current' ? [ownName] : []),
		...hostUpdates.flatMap(({ name, os }) => (os.state === 'current' ? [name] : []))
	];

	const answers = [
		...hostUpdates.map(({ name, security: info }) => ({ name, info })),
		...services.flatMap(({ vmid, title }) => [{ name: title, info: security?.[vmid] }, { name: title, info: appSecurity?.[vmid] }]),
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
		: [...systems, ...apps].some((row) => isPartly(row.holes)) ? 'partly'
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
	const attackedApps = apps.filter((row) => (row.holes?.exploited ?? 0) > 0);
	/** An app and the system of its container are one system here. */
	const attackedNames = [...new Set([...attacked, ...attackedApps].map(({ name }) => name))];
	const secure = systems.filter((row) => row.securityPackages > 0 && !attacked.includes(row));
	const openApps = apps.filter((row) => (row.holes?.count ?? 0) > 0);
	const otherApps = openApps.filter((row) => !attackedApps.includes(row));
	const agents = (...states: HelperHost['state'][]) => helpers.filter(({ state }) => states.includes(state)).map(({ name }) => name);
	const [outdated, missing, broken] = [agents('outdated'), agents('missing'), agents('problem')];
	const restart = hostUpdates.filter((host) => host.restart).map(({ name }) => name);
	const more = input.privileges ? sortPrivileges(input.privileges).more : [];
	const ask = text.findings;
	const app = 'Undryx Server';
	const troubledBy = (tone: 'bad' | 'warn') => troubled.filter((entry) => entry.tone === tone).map(({ name }) => name);
	const [backupBad, backupOld] = [troubledBy('bad'), troubledBy('warn')];
	const findings: Finding[] = [
		attackedNames.length > 0 && { id: 'exploited', tone: 'bad' as const, title: ask.exploited.title(attackedNames.length), systems: names(attackedNames), action: ask.exploited.action, refs: holes?.filter((hole) => hole.exploited).map(({ id }) => id) },
		backupBad.length > 0 && { id: 'backup-bad', tone: 'bad' as const, title: ask.backupBad.title(backupBad.length), systems: names(backupBad), action: ask.backupBad.action },
		secure.length > 0 && { id: 'security', tone: 'warn' as const, title: ask.security.title(secure.length, attacked.length > 0), systems: names(secure.map(({ name }) => name)), action: ask.security.action },
		otherApps.length > 0 && { id: 'apps', tone: 'warn' as const, title: ask.apps.title(otherApps.length, attackedApps.length > 0), systems: names(otherApps.map(({ name }) => name)), action: ask.apps.action },
		restart.length > 0 && { id: 'restart', tone: 'warn' as const, title: ask.restart.title, systems: names(restart), action: ask.restart.action },
		outdated.length > 0 && { id: 'agent', tone: 'warn' as const, title: ask.agentOld.title, systems: names(outdated), action: ask.agentOld.action },
		broken.length > 0 && { id: 'agent-problem', tone: 'warn' as const, title: ask.agentProblem.title, systems: names(broken), action: ask.agentProblem.action },
		missing.length > 0 && { id: 'agent-missing', tone: 'warn' as const, title: ask.agentMissing.title, systems: names(missing), action: ask.agentMissing.action },
		backupOld.length > 0 && { id: 'backup-warn', tone: 'warn' as const, title: ask.backupOld.title(backupOld.length), systems: names(backupOld), action: ask.backupOld.action },
		version?.newer && { id: 'version', tone: 'warn' as const, title: ask.version.title(version.newer), systems: app, action: ask.version.action },
		!input.secondFactor && { id: 'factor', tone: 'warn' as const, title: ask.factor.title, systems: app, action: ask.factor.action },
		more.length > 0 && { id: 'key', tone: 'warn' as const, title: ask.key.title, systems: app, action: ask.key.action(names(more)) }
	].filter((entry) => entry !== false && entry !== '' && entry != null);

	const vms = services.filter((service) => service.type !== 'lxc').map(({ title }) => title);
	const others = services.filter((service) => service.type === 'lxc' && !service.isOwn && noOsReason(service) !== null).map(({ title }) => title);
	const silent = [
		...services.flatMap(({ title, os, isOwn }) => (os?.state === 'unknown' && !isOwn ? [title] : [])),
		...(own.os === null || own.os.state === 'unknown' ? [ownName] : []),
		...hostUpdates.flatMap(({ name, os }) => (os.state === 'unknown' || os.state === 'outdated' ? [name] : []))
	];
	const noAnswer = systems.filter((row) => security !== null && !row.checking && isPartly(row.holes)).map(({ name }) => name);
	const unclearApps = apps.filter((row) => appSecurity !== null && !row.checking && isPartly(row.holes)).map(({ name }) => name);
	const backupUnclear = wanted.filter(({ info }) => info.tone === 'unknown' && !info.newUntil).map(({ service }) => service.title);
	const backupNew = wanted.filter(({ info }) => info.newUntil).map(({ service }) => service.title);
	const says = text.areas;
	const area = (id: Area['id'], ok: Area['tone'], value: string, ...ids: string[]): Area => {
		const own = findings.flatMap((finding, index) => (ids.includes(finding.id) ? [{ tone: finding.tone, number: index + 1 }] : []));
		return { id, value, findings: own.map(({ number }) => number), tone: own.some(({ tone }) => tone === 'bad') ? 'bad' : own.length > 0 ? 'warn' : ok };
	};
	const exploitedCount = holes?.filter((hole) => hole.exploited).length ?? 0;
	const checking = answers.some(({ info }) => info?.state === 'checking') || services.some(({ os }) => os?.state === 'checking') || own.os?.state === 'checking' || hostUpdates.some(({ os }) => os.state === 'checking');
	/** Whether every system has named all of its packages. VMs never do, that is said further down. */
	const allListed = !checking && silent.length === 0 && hostUpdates.every(({ os }) => os.state !== 'available' || !os.incomplete);
	const holesSure = holesState === 'known' && exploitedKnown && allListed;
	const waiting = systems.reduce((sum, row) => sum + row.securityPackages, 0);
	const appHoles = new Set(services.flatMap(({ vmid }) => { const info = appSecurity?.[vmid]; return info?.state === 'ready' ? closedHoles(info).map(({ id }) => id) : []; })).size;
	const appsSure = appSecurity !== null && apps.every((row) => !isPartly(row.holes)) && services.every(({ update }) => update?.state !== 'unknown' || update.byHand === 'current');
	const goodBackups = wanted.filter(({ info }) => info.tone === 'good').length;
	const currentAgents = agents('current').length;
	const hostsKnown = hostUpdates.length > 0 && hostUpdates.every(({ os }) => os.state === 'available' || os.state === 'current');
	const areas: Area[] = [
		area('exploited', holesSure ? 'good' : 'unknown', exploitedCount > 0 ? says.exploited(exploitedCount) : holesSure ? says.exploitedNone : (holesState === 'partly' || holesState === 'known') && exploitedKnown ? says.exploitedPartly : t().general.unknown, 'exploited'),
		area('security', allListed ? 'good' : 'unknown', waiting > 0 ? says.security(waiting, systems.filter((row) => row.securityPackages > 0).length) : allListed ? says.securityNone : says.securityPartly, 'security', ...(attacked.length > 0 ? ['exploited'] : [])),
		area('apps', appsSure ? 'good' : 'unknown', appHoles > 0 ? says.apps(appHoles, openApps.length) : appsSure ? says.appsNone : appSecurity === null || apps.some(({ checking: busy }) => busy) ? t().general.unknown : says.appsPartly, 'apps', ...(attackedApps.length > 0 ? ['exploited'] : [])),
		area('restart', hostsKnown ? 'good' : 'unknown', restart.length > 0 ? says.restart(names(restart)) : hostsKnown ? says.restartNone : says.restartPartly, 'restart'),
		area('backups', backupUnclear.length + backupNew.length > 0 || input.unreadableHosts.length > 0 ? 'unknown' : 'good', says.backups(goodBackups, wanted.length), 'backup-bad', 'backup-warn'),
		area('agent', currentAgents === helpers.length && helpers.length > 0 ? 'good' : 'unknown', helpers.length > 0 ? says.agent(currentAgents, helpers.length) : t().general.unknown, 'agent', 'agent-problem', 'agent-missing'),
		area('version', version?.checked ? 'good' : 'unknown', !version ? t().general.unknown : version.newer ? says.newer(version.now, version.newer) : version.checked ? says.newest(version.now) : says.unchecked(version.now), 'version'),
		area('factor', 'good', input.secondFactor ? says.factorOn : says.factorOff, 'factor'),
		area('key', input.privileges === null ? 'unknown' : 'good', input.privileges === null ? t().general.unknown : more.length > 0 ? says.keyMore : says.keyFits, 'key')
	];
	const gaps = text.unknown;
	const unknown = [
		security === null && gaps.expertOff,
		silent.length > 0 && gaps.systems(names(silent)),
		vms.length > 0 && gaps.vms(names(vms)),
		others.length > 0 && gaps.others(names(others)),
		noAnswer.length > 0 && gaps.holes(names(noAnswer)),
		unclearApps.length > 0 && gaps.apps(names(unclearApps)),
		holesState === 'unavailable' && gaps.offline,
		!exploitedKnown && gaps.exploited,
		version !== null && !version.checked && gaps.version,
		backupUnclear.length > 0 && gaps.backups(names(backupUnclear)),
		input.unreadableHosts.length > 0 && gaps.logs(names(input.unreadableHosts)),
		...gaps.always
	].filter((entry) => entry !== false);

	return {
		findings,
		systems,
		current,
		apps,
		holes,
		holesState,
		exploitedKnown,
		backups: { good: wanted.filter(({ info }) => info.tone === 'good').length, wanted: wanted.length, troubled, new: backupNew, exempt: withBackup.filter(({ info }) => info.exempt).map(({ service }) => service.title) },
		areas,
		scope: { hosts: hostUpdates.length, containers: services.length - vms.length, vms: vms.length },
		unknown,
		checking
	};
}
