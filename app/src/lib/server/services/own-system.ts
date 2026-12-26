import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { t } from '../../i18n/index.ts';
import type { OsInfo } from '../../types.ts';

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
const LINE = /^Inst ([a-z0-9][a-z0-9+.:-]{0,80}) (?:\[[^\]]*\] )?\(\S+ ([^[)]*)/;

export interface Waiting {
	at: number;
	/** null if it is neither Debian nor Ubuntu */
	name: string | null;
	packages: number;
	security: number;
	other: string[];
	error: 'sources' | 'check' | null;
}

/** Reads what deploy/container/packages.sh writes. The rules for the lines are the same as in helper/system.go. */
export function readWaiting(content: string): Waiting {
	const field = (name: string) => new RegExp(`^${name}=(.*)$`, 'm').exec(content)?.[1] ?? '';
	const found = content.split('\n').flatMap((line) => {
		const [, name, origin] = LINE.exec(line) ?? [];
		return name && origin !== undefined ? [{ name, origin }] : [];
	});
	const system = names[field('ID')];
	const version = field('VERSION');
	return {
		at: Number(field('AT')) || 0,
		name: system ? (/^\d[\d.]{0,9}$/.test(version) ? `${system} ${version}` : system) : null,
		packages: found.length,
		security: found.filter(({ origin }) => /security/i.test(origin)).length,
		other: found.filter(({ origin }) => !/^(Debian|Ubuntu)/.test(origin)).map(({ name }) => name).slice(0, 5),
		// Nothing found, but not everything was asked: that is not the same as "up to date".
		error: !field('COMPLETE') ? 'check' : field('INCOMPLETE') && found.length === 0 ? 'sources' : null
	};
}

export interface OwnSystem {
	/** What is known, at once. Asks for a new look if that is too old. null if nobody can look. */
	view(): OsInfo | null;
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
			const old = outdated || now() - found.at > (found.error ? RETRY : FRESH);
			if (old && now() - changedAt >= QUIET && (!unanswered || now() - askedAt >= RETRY)) ask();

			const failed: OsInfo = { state: 'unknown', reason: t().updates.reasons.failed };
			if (outdated) return unanswered && now() - askedAt > PATIENCE ? failed : { state: 'checking' };
			if (found.name === null) return null;
			if (found.error === 'sources') return { state: 'unknown', reason: t().updates.reasons.sources };
			if (found.error || now() - found.at > TOO_OLD) return failed;
			const { name, packages, security, other, at } = found;
			return packages > 0 ? { state: 'available', name, packages, security, other } : { state: 'current', name, checkedAt: at };
		}
	};
}

export const createDemoOwnSystem = (): OwnSystem => ({ view: () => ({ state: 'available', name: 'Debian 13', packages: 6, security: 2, other: [] }) });
