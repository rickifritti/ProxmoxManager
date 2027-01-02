import { pluralOf } from '../plural.ts';
import type { Texts } from '../index.ts';

const plural = pluralOf('en');

export default {
	title: 'Security report',
	hint: 'Vulnerabilities, updates and backups on a few pages, also as a PDF',
	save: 'Save as PDF',
	saveHint: 'This opens the print window. Choose “Save as PDF” there.',
	private: 'The report shows where you are vulnerable. Only pass it on to people you trust. It contains no IP addresses.',
	checking: 'The check is still running. Wait a moment, then the report is complete.',
	incomplete: 'This report is incomplete. The check was still running when it was saved.',
	confidential: 'Confidential',
	number: (index) => `F-${String(index).padStart(2, '0')}`,
	facts: {
		asOf: 'As of', scope: 'Scope', sources: 'Sources', kind: 'Type',
		scopeText: (hosts, containers, vms) => `${plural(hosts, { one: '1 Proxmox host', other: `${hosts} Proxmox hosts` })}, ${plural(containers, { one: '1 container', other: `${containers} containers` })}, ${plural(vms, { one: '1 VM', other: `${vms} VMs` })}`,
		sourcesText: (holes) => `Proxmox, Update Agent${holes ? ', OSV.dev, security advisories on GitHub, CISA list of exploited vulnerabilities' : ''}`,
		kindText: 'Automatic snapshot, not an independent audit'
	},
	summary: {
		title: 'Result',
		open: (count, urgent) => `${plural(count, { one: 'One thing is open', other: `${count} things are open` })}${urgent > 0 ? `, ${urgent} of them urgent` : ''}.`,
		good: 'Nothing open, as far as the app knows.',
		limits: 'What the app does not know is listed in section 5.',
		spread: 'Vulnerabilities by severity (CVSS)'
	},
	tones: { bad: 'Urgent', warn: 'Open', good: 'OK', unknown: 'Unknown' },
	/** Instead of the numbers, if no vulnerability can be listed */
	noHoles: {
		holesNone: 'none open',
		holesPartly: 'partly unknown',
		holesUnavailable: 'could not be looked up',
		holesChecking: 'being checked',
		notAsked: 'not looked up'
	},
	findings: {
		title: 'Findings',
		none: 'The app found no open points.',
		affected: 'Affected',
		action: 'Recommendation',
		refs: 'Vulnerabilities',
		exploited: { title: (count) => plural(count, { one: 'One system has vulnerabilities that are already exploited', other: `${count} systems have vulnerabilities that are already exploited` }), action: 'Install the updates here first.' },
		security: { title: (count, more) => plural(count, { one: `Security updates are waiting on one ${more ? 'more ' : ''}system`, other: `Security updates are waiting on ${count} ${more ? 'more ' : ''}systems` }), action: 'Install the OS updates.' },
		apps: { title: (count, more) => plural(count, { one: `For one ${more ? 'more ' : ''}app, an update fixes known vulnerabilities`, other: `For ${count} ${more ? 'more ' : ''}apps, an update fixes known vulnerabilities` }), action: 'Install the app updates.' },
		backupBad: { title: (count) => plural(count, { one: 'One service has no backup, or it failed', other: `${count} services have no backup, or it failed` }), action: 'Look up the reason under “Backups” and make a new backup.' },
		backupOld: { title: (count) => plural(count, { one: 'The backup of one service is too old or missing', other: `The backups of ${count} services are too old or missing` }), action: 'Make a new backup and look at the backup job in Proxmox.' },
		restart: { title: 'A new kernel is installed, but not running yet', action: 'Restart the host.' },
		agentOld: { title: 'The Update Agent is outdated', action: 'Update it. “Settings” > “Update Agent” shows the command.' },
		agentProblem: { title: 'The Update Agent reports a problem', action: '“Settings” > “Update Agent” shows the reason.' },
		agentMissing: { title: 'The Update Agent is missing', action: 'Set it up. Without it, the app does not know which updates are waiting there.' },
		version: { title: (version) => `Undryx Server ${version} is available`, action: 'Start the update on the overview page.' },
		factor: { title: 'Two-factor sign-in is off', action: 'Turn it on in your account. Without it, the password is enough to get in.' },
		key: { title: 'The API key may do more than the app needs', action: (privileges) => `Remove these privileges: ${privileges}` }
	},
	areas: {
		title: 'Overview by area', area: 'Area', state: 'State', rating: 'Rating', finding: 'See',
		names: { exploited: 'Exploited vulnerabilities', security: 'Security updates', apps: 'Vulnerabilities in apps', restart: 'Host restart', backups: 'Backups', agent: 'Update Agent', version: 'Version of the app', factor: 'Sign-in to the app', key: 'API key' },
		exploited: (count) => plural(count, { one: '1 vulnerability is already exploited', other: `${count} vulnerabilities are already exploited` }),
		exploitedNone: 'None known', exploitedPartly: 'None found, but not everything is known',
		security: (packages, systems) => `${plural(packages, { one: '1 package', other: `${packages} packages` })} waiting on ${plural(systems, { one: '1 system', other: `${systems} systems` })}`,
		apps: (holes, apps) => `Updates fix ${plural(holes, { one: '1 vulnerability', other: `${holes} vulnerabilities` })} in ${plural(apps, { one: '1 app', other: `${apps} apps` })}`,
		appsNone: 'None known', appsPartly: 'None found, but not everything is known',
		securityNone: 'None waiting', securityPartly: 'None found, but not all systems are known',
		restart: (hosts) => `Needed: ${hosts}`, restartNone: 'Not needed', restartPartly: 'Not known for all hosts',
		backups: (good, all) => `${good} of ${all} services backed up`,
		agent: (current, all) => `Up to date on ${current} of ${all} hosts`,
		newest: (version) => `${version}, up to date`, unchecked: (version) => `${version}, not checked lately`, newer: (version, newer) => `${version}, ${newer} is available`,
		factorOn: 'Password and code from the phone', factorOff: 'Password only',
		keyFits: 'Has only the privileges it needs', keyMore: 'Has more privileges than it needs'
	},
	systems: {
		title: 'Systems with waiting updates',
		name: 'System',
		waiting: 'Waiting',
		holes: 'Vulnerabilities this fixes',
		kinds: { container: 'Container', own: 'Container of the app', host: 'Proxmox host' },
		packages: (count, security) => `${plural(count, { one: '1 package', other: `${count} packages` })}${security > 0 ? `, ${security} for security` : ''}`,
		count: (count) => plural(count, { one: '1 vulnerability', other: `${count} vulnerabilities` }),
		exploited: (count) => `${count} already exploited`,
		noHoles: 'none known',
		partly: (count) => `unknown for ${plural(count, { one: '1 package', other: `${count} packages` })}`,
		notAsked: 'not looked up',
		checking: 'being checked',
		unknown: 'unknown',
		current: (count, systems) => `${plural(count, { one: '1 system is up to date', other: `${count} systems are up to date` })}: ${systems}`,
		none: 'No updates are waiting, as far as the app knows.'
	},
	apps: {
		title: 'Waiting app updates', none: 'None, as far as the app knows.',
		notAsked: 'Whether they fix vulnerabilities was not looked up.',
		checking: 'Vulnerabilities are being checked',
		unknown: 'Unknown whether this fixes vulnerabilities',
		unclear: (count) => plural(count, { one: '1 advisory is unclear', other: `${count} advisories are unclear` })
	},
	backups: {
		title: 'Backups',
		good: (good, all) => `${good} of ${all} services are backed up.`,
		new: (services) => `Newly created and without a backup yet: ${services}`,
		exempt: (services) => `No backup on purpose: ${services}`
	},
	list: {
		title: 'Appendix: vulnerabilities in detail',
		about: 'The waiting updates of the OS and the apps fix them. Each one is listed once, even if several systems have it.',
		id: 'Vulnerability',
		score: 'Score',
		packages: 'Package or app',
		systems: 'Systems',
		exploited: 'already exploited'
	},
	unknown: {
		title: 'What this report does not know',
		expertOff: 'Which vulnerabilities the updates fix. For this, the expert view has to be on in the settings.',
		systems: (systems) => `Whether OS updates are waiting here: ${systems}`,
		vms: (services) => `What is waiting in the VMs: ${services}`,
		others: (services) => `What is waiting in containers without Debian or Ubuntu: ${services}`,
		holes: (systems) => `For some of the packages, which vulnerabilities they fix: ${systems}`,
		apps: (services) => `Which vulnerabilities these app updates fix, at least in part: ${services}`,
		offline: 'Whether there are more vulnerabilities. Not everything could be looked up.',
		exploited: 'Whether vulnerabilities are already exploited. The list could not be loaded.',
		version: 'Whether there is a newer version of Undryx Server. GitHub has not been reachable lately.',
		backups: (services) => `Whether these services are backed up: ${services}`,
		logs: (hosts) => `What is in the logs of ${hosts}. The details on backups may be outdated.`,
		always: ['Vulnerabilities that no update fixes yet', 'Whether backups can really be restored', 'Open ports, firewall rules, passwords and settings of your services']
	},
	madeWith: (version) => `Made with Undryx Server${version ? ` ${version}` : ''}. The report is a snapshot and not an independent audit.`
} satisfies Texts['report'];
