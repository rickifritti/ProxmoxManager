import { keep, type Kept, type KeptProblem } from '../../i18n/kept.ts';

/**
 * What apt says in the log of an update when it leaves out a package source.
 * The log comes from the container, so nothing of it is trusted: of a source only
 * its host name is taken, and the command is made of the fixed parts below.
 */
const FLAGS = {
	Origin: '--allow-releaseinfo-change-origin',
	Label: '--allow-releaseinfo-change-label',
	Suite: '--allow-releaseinfo-change-suite',
	Codename: '--allow-releaseinfo-change-codename',
	Version: '--allow-releaseinfo-change-version'
};
type Field = keyof typeof FLAGS;
const fields = Object.keys(FLAGS) as Field[];

export interface SourceTrouble {
	/** What has changed about sources that apt only uses again after someone agrees */
	changed: Field[];
	/** Host names of these sources. Can be empty although something has changed. */
	consent: string[];
	/** Host names of sources that could not be loaded or used for another reason */
	missing: string[];
}

const CHANGED = /^(?:E|Error): Repository '(\S{1,500})[^']*' changed its '(Origin|Label|Suite|Codename|Version)' value from /;
const MISSING = [
	/^(?:E|Error): Failed to fetch (\S{1,500})/,
	/^(?:E|Error): The repository '(\S{1,500})/,
	/^(?:E|W|Error|Warning): .{0,300}GPG error: (\S{1,500})/
];
/** More names help nobody, and a container could make up any number of them. */
const MAX_HOSTS = 5;
const HOST = /^(?=.{1,253}$)[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/;

function hostOf(address: string): string | null {
	const url = URL.canParse(address) ? new URL(address) : null;
	return url && ['http:', 'https:'].includes(url.protocol) && HOST.test(url.hostname) ? url.hostname : null;
}

/** The lines of the update itself, without those of the backup before it */
function updatePart(log: string): string[] {
	const lines = log.split('\n');
	const start = lines.findIndex((line) => line.startsWith('== OS-Update von '));
	if (start < 0) return [];
	const end = lines.findIndex((line, index) => index > start && line.startsWith('== '));
	return lines.slice(start + 1, end < 0 ? undefined : end);
}

export function readSourceTrouble(log: string): SourceTrouble {
	const changed = new Set<Field>();
	const consent = new Set<string>();
	const missing = new Set<string>();
	const add = (hosts: Set<string>, address: string) => {
		const host = hostOf(address);
		if (host && hosts.size < MAX_HOSTS) hosts.add(host);
	};
	for (const line of updatePart(log)) {
		const change = CHANGED.exec(line);
		if (change) {
			changed.add(change[2] as Field);
			add(consent, change[1]!);
			continue;
		}
		const address = MISSING.map((pattern) => pattern.exec(line)?.[1]).find(Boolean);
		if (address) add(missing, address);
	}
	return { changed: fields.filter((field) => changed.has(field)), consent: [...consent], missing: [...missing].filter((host) => !consent.has(host)) };
}

/** Explains it better than "not all sources have answered". null if the log says nothing about it. */
export function sourceProblem({ changed, consent, missing }: SourceTrouble, detail: Kept): KeptProblem | null {
	if (changed.length > 0) {
		const command = `apt update ${changed.map((field) => FLAGS[field]).join(' ')}`;
		return {
			title: keep((texts) => texts.helper.sourceConsent.title),
			hint: keep((texts) => texts.helper.sourceConsent.hint(consent, missing, command)),
			// What the agent says would be wrong here: the source has answered.
			detail: `apt: ${changed.map((field) => `changed its '${field}' value`).join(', ')}`
		};
	}
	if (missing.length === 0) return null;
	return { title: keep((texts) => texts.helper.sourceMissing.title), hint: keep((texts) => texts.helper.sourceMissing.hint(missing)), detail };
}
