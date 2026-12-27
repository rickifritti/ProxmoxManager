import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { t } from '../../i18n/index.ts';
import type { OsInfo } from '../../types.ts';
import { demoOwnPackages } from '../helper/demo.ts';
import type { HelperPackage, HelperSystem } from '../helper/source.ts';

const HOUR = 3600;
/** How long the number of waiting packages is believed, as in the helper */
const FRESH = 6 * HOUR;
/** After an error, or if nobody answered */
const RETRY = 15 * 60;
/** Longer than the system service may take */
const PATIENCE = 6 * 60;
/** Without an answer for this long, the old one says nothing any more. */
const TOO_OLD = 24 * HOUR;
/** Packages are being installed as long as their list keeps changing. */
const QUIET = 60;
const names: Record<string, string> = { debian: 'Debian', ubuntu: 'Ubuntu' };
const MARKER = '\n@@proxmoxmanager-sources@@\n';
const MAX_PACKAGES = 1000;
const LINE = /^Inst ([a-z0-9][a-z0-9+.:-]{0,80}) (?:\[([^\]]*)\] )?\((\S+) ([^[)]*)/;
const NAME = /^[a-z0-9][a-z0-9+.-]{0,80}$/;
const VERSION = /^[0-9][A-Za-z0-9.+~:-]{0,100}$/;

export interface Waiting {
	at: number;
	/** null if it is neither Debian nor Ubuntu */
	name: string | null;
	packages: number;
	security: number;
	other: string[];
	/** null: written by an older version, which did not note the sources */
	list: HelperPackage[] | null;
	error: 'sources' | 'check' | null;
}

interface Origin {
	name: string;
	version: string;
}

/** The source package of each package and its version. The keys are "name version". */
function readSources(content: string): Map<string, Origin> {
	const origins = new Map<string, Origin>();
	let [name, version, source] = ['', '', ''];
	const keep = () => {
		if (!name || !version) return;
		// Without this line, or without a version in it, the source is called the same.
		const [, from, number] = /^(\S+)(?: \((\S+)\))?$/.exec(source) ?? [];
		origins.set(`${name} ${version}`, { name: from ?? name, version: number ?? version });
	};
	for (const line of content.split('\n')) {
		const [, key, value = ''] = /^(\w+): (.*)$/.exec(line.trim()) ?? [];
		if (key === 'Installed') {
			const [installed, number, from, fromNumber, more] = value.split(/\s+/);
			if (fromNumber && more === undefined) origins.set(`${installed} ${number}`, { name: from!, version: fromNumber });
		} else if (key === 'Package') {
			keep();
			[name, version, source] = [value, '', ''];
		} else if (key === 'Version') version = value;
		else if (key === 'Source') source = value;
	}
	keep();
	return origins;
}

function toPackage([, name, from, to, origin]: RegExpExecArray, origins: Map<string, Origin>): HelperPackage {
	const originOf = (version: string) => {
		const found = origins.get(`${name!.split(':')[0]} ${version}`);
		return found && NAME.test(found.name) && VERSION.test(found.version) ? found : null;
	};
	const after = originOf(to!);
	const before = from ? originOf(from) : null;
	// Compared is only what comes from the same source.
	const known = after !== null && (!from || before?.name === after.name);
	return {
		name: name!,
		from: from || null,
		to: to!,
		security: /security/i.test(origin!),
		foreign: !/^(Debian|Ubuntu)/.test(origin!),
		source: known ? after.name : null,
		sourceFrom: known ? (before?.version ?? null) : null,
		sourceTo: known ? after.version : null
	};
}

/** Reads what deploy/container/packages.sh writes. The rules for the lines are the same as in helper/system.go. */
export function readWaiting(content: string): Waiting {
	const [head = '', sources] = content.split(MARKER);
	const field = (name: string) => new RegExp(`^${name}=(.*)$`, 'm').exec(head)?.[1] ?? '';
	const origins = readSources(sources ?? '');
	const found = head.split('\n').flatMap((line) => {
		const match = LINE.exec(line);
		return match ? [toPackage(match, origins)] : [];
	});
	const system = names[field('ID')];
	const version = field('VERSION');
	return {
		at: Number(field('AT')) || 0,
		name: system ? (/^\d[\d.]{0,9}$/.test(version) ? `${system} ${version}` : system) : null,
		packages: found.length,
		security: found.filter((entry) => entry.security).length,
		other: found.filter((entry) => entry.foreign).map(({ name }) => name).slice(0, 5),
		list: sources === undefined ? null : found.slice(0, MAX_PACKAGES),
		// Nothing found, but not everything was asked: that is not the same as "up to date".
		error: !field('COMPLETE') ? 'check' : field('INCOMPLETE') && found.length === 0 ? 'sources' : null
	};
}

export interface OwnSystem {
	/** What is known, at once. Asks for a new look if that is too old. null if nobody can look. */
	view(): OsInfo | null;
	/** The waiting packages one by one. null if they are not known yet. */
	packages(): Pick<HelperSystem, 'name' | 'packages' | 'list'> | null;
}

export interface OwnSystemDeps {
	/** Its existence makes the system service start. The content does not matter. */
	requestFile: string;
	/** Written by the system service */
	resultFile: string;
	/** Changes with every package that is installed */
	packagesFile: string;
	unitFile: string;
	now?: () => number;
}

/**
 * The packages of the container that the app itself runs in. The helper never
 * touches this one. The app may not load lists of packages either, so a small
 * system service looks for it. Installing them is up to the user.
 */
export function createOwnSystem({ requestFile, resultFile, packagesFile, unitFile, now = () => Math.floor(Date.now() / 1000) }: OwnSystemDeps): OwnSystem {
	let askedAt = 0;
	const read = (): Waiting | null => {
		try {
			return readWaiting(readFileSync(resultFile, 'utf8'));
		} catch {
			// Nobody has looked since the container started.
			return null;
		}
	};
	function ask() {
		askedAt = now();
		try {
			// A new file, in case the last one was never picked up.
			rmSync(requestFile, { force: true });
			writeFileSync(requestFile, '');
		} catch (error) {
			// The rest of the page must not suffer. The view says that nothing is known.
			console.error('Could not ask for the packages of this container:', error);
		}
	}

	return {
		view() {
			if (!existsSync(unitFile)) return null;
			const found = read();
			const changedAt = Math.floor((statSync(packagesFile, { throwIfNoEntry: false })?.mtimeMs ?? 0) / 1000);
			const outdated = found === null || found.at < changedAt;
			const unanswered = askedAt > 0 && (found?.at ?? 0) < askedAt;
			// After an update of the app, the last answer may still be one without the sources.
			const incomplete = found?.list === null && askedAt === 0;
			const old = outdated || incomplete || now() - found.at > (found.error ? RETRY : FRESH);
			if (old && now() - changedAt >= QUIET && (!unanswered || now() - askedAt >= RETRY)) ask();

			const failed: OsInfo = { state: 'unknown', reason: t().updates.reasons.failed };
			if (outdated) return unanswered && now() - askedAt > PATIENCE ? failed : { state: 'checking' };
			if (found.name === null) return null;
			if (found.error === 'sources') return { state: 'unknown', reason: t().updates.reasons.sources };
			if (found.error || now() - found.at > TOO_OLD) return failed;
			const { name, packages, security, other, at } = found;
			return packages > 0 ? { state: 'available', name, packages, security, other } : { state: 'current', name, checkedAt: at };
		},
		packages() {
			const found = read();
			return found?.name && found.list ? { name: found.name, packages: found.packages, list: found.list } : null;
		}
	};
}

export function createDemoOwnSystem(): OwnSystem {
	const [name, list] = ['Debian 13', demoOwnPackages];
	return {
		view: () => ({ state: 'available', name, packages: list.length, security: list.filter((entry) => entry.security).length, other: [] }),
		packages: () => ({ name, packages: list.length, list })
	};
}
