import { t, type Texts } from '../../i18n/index.ts';
import { compareVersions } from './script-versions.ts';

/** What is known before an update. null: unknown, so the note is shown to be on the safe side. */
interface Known {
	installed: string | null;
	latest: string | null;
}

interface Caution {
	/** Whether it concerns this version. Without it, the note always belongs to a waiting update. */
	when?: (known: Known) => boolean;
	text: (texts: Texts['updates']['cautions']) => string;
}

const isBelow = (version: string | null, limit: string) => version === null || compareVersions(version, limit) < 0;
/** The script never goes further than this on its own, so an app can be up to date and still have a step ahead. */
const below = (limit: string) => ({ installed }: Known) => isBelow(installed, limit);
const crosses = (limit: string) => ({ installed, latest }: Known) => isBelow(installed, limit) && (latest === null || !isBelow(latest, limit));

/**
 * Updates that need more than a click, as their community scripts say. Each text names
 * the version it is about, because that is not always known. Checked on 2027-01-01.
 */
const cautions: Record<string, Caution> = {
	// The script stops or stays on the old version when nobody can answer.
	'paperless-ngx': { when: crosses('3'), text: (texts) => texts.paperless },
	'gitea-mirror': { when: crosses('3'), text: (texts) => texts.giteaMirror },
	vikunja: { when: crosses('1'), text: (texts) => texts.vikunja },
	ironclaw: { when: crosses('1'), text: (texts) => texts.ironclaw },
	tududi: { when: below('2'), text: (texts) => texts.tududi },
	stalwart: { when: below('1'), text: (texts) => texts.stalwart },
	jellyseerr: { when: () => true, text: (texts) => texts.seerr },
	overseerr: { when: () => true, text: (texts) => texts.seerr },
	komodo: { text: (texts) => texts.komodo },
	'alpine-komodo': { text: (texts) => texts.komodo },
	// The script refuses the step.
	qbittorrent: { when: below('5'), text: (texts) => texts.newContainer('4') },
	profilarr: { when: below('2'), text: (texts) => texts.newContainer('1') },
	// Before 2.0 they were called r1945 and so on.
	projectsend: { when: ({ installed }) => isBelow(installed, '2') || !/^\d+\.\d/.test(installed!), text: (texts) => texts.newContainer('1') },
	chibisafe: { when: below('7'), text: (texts) => texts.newContainer('6') },
	pangolin: { when: crosses('1.20'), text: (texts) => texts.pangolin },
	authentik: { when: crosses('2026.11'), text: (texts) => texts.authentik },
	// The script goes on without asking.
	erpnext: { when: below('16'), text: (texts) => texts.erpnext },
	martin: { when: crosses('2'), text: (texts) => texts.martin },
	reitti: { when: crosses('5'), text: (texts) => texts.reitti },
	langfuse: { text: (texts) => texts.langfuse }
};
/** Its script only stops if it cannot tell the installed version. Otherwise it stays on the same major version. */
const harmless = new Set(['zabbix']);

/** These end without an update on an older Debian. */
const needsDebian13 = new Set(['convertx', 'flaresolverr', 'immich', 'zabbix']);

interface Update extends Known {
	script: string;
	/** For example "Debian 12". null: unknown */
	system: string | null;
	/** The script can stop because it needs answers */
	stops: boolean;
	/** false: up to date. Then only the next big step counts. */
	waiting: boolean;
}

/** What to know before the update of an app, or null */
export function cautionFor({ script, system, stops, waiting, ...known }: Update): string | null {
	const { cautions: texts } = t().updates;
	const debian = /^Debian (\d+)/.exec(system ?? '')?.[1];
	if (debian && Number(debian) < 13 && needsDebian13.has(script)) return texts.debian(debian);
	const found = cautions[script];
	if (found) {
		return (found.when ? found.when(known) : waiting) ? found.text(texts) : null;
	}
	return stops && waiting && !harmless.has(script) ? texts.stops : null;
}
