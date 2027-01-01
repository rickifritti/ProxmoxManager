import { highestVersion } from './script-versions.ts';

export type Forge = 'github' | 'gitlab' | 'codeberg';
/** A fixed text, or the part of the installed version that an update never leaves, for example "5." */
export type Prefix = string | { same: 'major' | 'minor' };

/** Where a community script gets new versions from */
export type Source = {
	/** Name of the version file in the container */
	app: string;
	repo: string;
} & (
	| {
			kind: 'release';
			forge: Forge;
			/** Only for GitLab */
			host: string;
			/** Fixed by the script, so the latest release does not matter */
			pinned: string | null;
			prefix: Prefix;
			/** Early releases count too */
			early: boolean;
	  }
	| { kind: 'tag'; prefix: Prefix }
	/** There are no versions, only the newest state of the code */
	| { kind: 'branch'; branch: string }
);

/** Why the update command does nothing for the app: it has its own way, updates itself, needs a new container, has none, or the script is gone. */
export type ByHand = 'web' | 'itself' | 'new' | 'none' | 'gone';

export interface ScriptInfo {
	/** Several only if it depends on the installed version which one counts */
	sources: Source[];
	byHand: ByHand | null;
	/** It can end without an update because it needs answers that only a person can give */
	stops: boolean;
}

const CALL = /^([^#\n]*?)\b(check_for|fetch_and_deploy)_(gh|gl|codeberg)_(release|tag|branch) +"([^"\n]*)" +"([^"\n]*)"(?: +"([^"\n]*)")?(?: +"([^"\n]*)")?(?: +"([^"\n]*)")?/gm;
const FORGES: Record<string, Forge> = { gh: 'github', gl: 'gitlab', codeberg: 'codeberg' };
const REPO = { github: /^[\w.-]+\/[\w.-]+$/, gitlab: /^[\w.-]+(?:\/[\w.-]+){1,5}$/, codeberg: /^[\w.-]+\/[\w.-]+$/ };
/** The script only chooses between these. It never leads the app to another address. */
const GITLAB_HOSTS = ['gitlab.com', 'gitlab.torproject.org'];

/** What a script says when its update command leaves the app alone */
const BY_HAND: [ByHand, RegExp][] = [
	['itself', /updates itself/i],
	['web', /(?:updated|update) via (?:the )?(?:user|web) interface|use the applications? web interface|built-in updater|to update use the /i],
	['new', /create a new container and transfer/i],
	['none', /provide an update function|no update function provided/i],
	['gone', /no longer available/i]
];

const lettersOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/** How well a name fits the script: 2 is the same, 1 is a part of it, as in "adguard" and "AdGuardHome". */
function closeness(name: string, script: string): number {
	const [a, b] = [lettersOf(name), lettersOf(script)];
	if (a === b) return 2;
	// Short names only count as the first word, as in "zot" and "zot-registry".
	if (`${name}-`.toLowerCase().startsWith(`${script}-`) || `${script}-`.startsWith(`${name.toLowerCase()}-`)) return 1;
	return Math.min(a.length, b.length) >= 4 && (a.includes(b) || b.includes(a)) ? 1 : 0;
}

/** The text in quotes behind a command. undefined: it only gets its value when the script runs. Several if that depends on what is installed. */
function valuesOf(text: string, script: string): (string | undefined)[] {
	if (!text.includes('$')) return [text];
	const name = /^\$\{?(\w+)\}?$/.exec(text)?.[1];
	if (!name) return [/^\$\{\w+:-([\w./+-]*)\}$/.exec(text)?.[1]];
	const list = new RegExp(`\\bfor +${name} +in +"\\$\\{(\\w+)\\[@\\]\\}"`).exec(script)?.[1];
	// It installs all of these one after the other and ends at the highest.
	if (list) {
		const entries = [...script.matchAll(new RegExp(`^\\s*${list}=\\(([^)\\n]*)\\)`, 'gm'))].flatMap((match) => match[1]!.match(/[\w./+-]+/g) ?? []);
		return [highestVersion(entries) ?? undefined];
	}
	const given = [...script.matchAll(new RegExp(`^\\s*(?:local +)?${name}=(.*)$`, 'gm'))].map((match) => /^"?([\w./+-]*)"?\s*$/.exec(match[1]!)?.[1]);
	return given.length > 0 ? given : [undefined];
}

function prefixOf(text: string): Prefix | undefined {
	if (!text.includes('$')) return text;
	if (/^\$\{\w+%\.\*\}\.$/.test(text)) return { same: 'minor' };
	if (/^\$\(cut -d\. -f1 [^)]*\)\.$/.test(text)) return { same: 'major' };
	return undefined;
}

function sourcesOf(call: RegExpMatchArray, script: string): (Source | null)[] {
	const [, before = '', command, short, type, name = '', repo = '', third = '', fourth = '', fifth = ''] = call;
	const forge = FORGES[short!]!;
	if (!name || name.includes('$') || !REPO[forge].test(repo) || repo.split('/').includes('..')) return [null];
	const base = { app: name.toLowerCase().replaceAll(' ', ''), repo };
	if (type === 'branch') return [{ ...base, kind: 'branch', branch: /^[\w./-]+$/.test(third) ? third : 'HEAD' }];
	const prefix = prefixOf(command === 'check_for' ? (type === 'tag' ? third : fifth) : '');
	if (prefix === undefined) return [null];
	if (type === 'tag') return [forge === 'github' ? { ...base, kind: 'tag', prefix } : null];
	const host = /GITLAB_URL="?https:\/\/([\w.-]+)/.exec(before)?.[1] ?? GITLAB_HOSTS[0]!;
	if (!GITLAB_HOSTS.includes(host)) return [null];
	return valuesOf(command === 'check_for' ? third : fourth, script).map((pinned) =>
		// Something is fixed here, but it cannot be read. Better unknown than wrong.
		pinned === undefined ? null : { ...base, kind: 'release', forge, host, pinned: pinned === '' || pinned === 'latest' ? null : pinned, prefix, early: before.includes('GH_INCLUDE_PRERELEASE=1') }
	);
}

/** A script can have one way for Alpine and another one for everything else. */
function partFor(script: string, alpine: boolean): string {
	const own = /^(?:function +)?update_alpine *\(\) *\{\n[\s\S]*?^\}/m.exec(script)?.[0];
	if (!own) return script;
	return alpine ? own : script.replace(own, '');
}

/**
 * Reads where a script gets new versions from. Many also look for a database or
 * a tool first, so what belongs to the app is found by its name.
 */
export function parseScript(name: string, text: string, alpine = false): ScriptInfo {
	// What comes after that line only runs during the installation.
	const script = partFor(text.replaceAll('\\\n', ' ').split(/^start$/m)[0]!, alpine);
	const calls = [...script.matchAll(CALL)].map((call) => ({ call, fit: Math.max(closeness(call[5]!, name), closeness(call[6]!.split('/').at(-1)!, name)) }));
	// If nothing fits, the script only asks about a tool and updates the app in another way.
	const own = calls.filter(({ fit }) => fit > 0);
	const checks = own.filter(({ call }) => call[2] === 'check_for');
	// Some scripts install without asking first.
	const found = checks.length > 0 ? checks : own;
	const best = Math.max(...found.map(({ fit }) => fit));
	const main = found.find(({ fit }) => fit === best)?.call[5]?.toLowerCase();
	const sources = found
		.filter(({ call, fit }) => fit === best && call[5]!.toLowerCase() === main)
		.flatMap(({ call }) => sourcesOf(call, script));
	// This code means that the update has to be started by hand in the console.
	const stops = /\bexit 75\b/.test(script);
	// If one of them cannot be read, it may be the one that counts.
	if (sources.length > 0) return { sources: sources.every((source) => source !== null) ? unique(sources) : [], byHand: null, stops };
	return { sources: [], byHand: BY_HAND.find(([, pattern]) => pattern.test(script))?.[0] ?? null, stops };
}

const unique = (sources: Source[]): Source[] => [...new Map(sources.map((source) => [JSON.stringify(source), source])).values()];
