import { pluralOf } from '../plural.ts';
import type { Texts } from '../index.ts';

const plural = pluralOf('en');

export default {
	title: 'Security report',
	hint: 'Vulnerabilities, updates and backups on a few pages, also as a PDF',
	about: 'What the app knows about the security of your cluster right now.',
	save: 'Save as PDF',
	saveHint: 'This opens the print window. Choose “Save as PDF” there.',
	private: 'The report shows where you are vulnerable. Only pass it on to people you trust. It contains no IP addresses.',
	checking: 'The app is still looking. Wait a moment, then the report is complete.',
	incomplete: 'This report is incomplete. The app was still looking when it was saved.',
	asOf: (moment) => `As of ${moment}`,
	headline: {
		open: (count) => plural(count, { one: 'One thing is open', other: `${count} things are open` }),
		good: 'Nothing open',
		but: 'What the app does not know is listed under “What this report does not know”.'
	},
	tiles: {
		holes: 'Known vulnerabilities',
		holesNone: 'none open',
		holesExploited: (count) => `${count} already exploited`,
		holesOpen: 'fixed by updates',
		holesPartly: 'partly unknown',
		holesUnavailable: 'could not be looked up',
		holesChecking: 'being checked',
		exploitedUnknown: 'unknown if exploited',
		notAsked: 'not looked up',
		security: 'Security updates',
		securityOn: (count) => plural(count, { one: 'on 1 system', other: `on ${count} systems` }),
		backups: 'Backups',
		backedUp: 'backed up',
		signIn: 'Sign-in',
		factorOn: '2 factors',
		factorOff: '1 factor',
		factorOnText: 'password and code',
		factorOffText: 'password only'
	},
	findings: {
		title: 'What is open',
		none: 'The app found nothing that needs you.',
		exploited: {
			title: (count) => plural(count, { one: 'One system has vulnerabilities that are already exploited', other: `${count} systems have vulnerabilities that are already exploited` }),
			text: (systems) => `${systems}. Update here first.`
		},
		security: { title: (count, more) => plural(count, { one: `Security updates are waiting on one ${more ? 'more ' : ''}system`, other: `Security updates are waiting on ${count} ${more ? 'more ' : ''}systems` }) },
		backupBad: (count) => plural(count, { one: 'One service has no backup, or it failed', other: `${count} services have no backup, or it failed` }),
		backupOld: (count) => plural(count, { one: 'The backup of one service is too old', other: `The backups of ${count} services are too old` }),
		restart: { title: (hosts) => `${hosts}: restart needed`, text: 'The new kernel is installed, but not running yet.' },
		agentOld: { title: (hosts) => `Update Agent outdated: ${hosts}`, text: 'You find the command under “Settings” > “Update Agent”.' },
		agentProblem: { title: (hosts) => `Update Agent with a problem: ${hosts}`, text: 'You find the reason under “Settings” > “Update Agent”.' },
		agentMissing: { title: (hosts) => `Update Agent missing: ${hosts}`, text: 'Without it, the app does not know which updates are waiting there.' },
		version: { title: (version) => `ProxmoxManager ${version} is available`, text: 'You start the update on the overview page.' },
		factor: { title: 'Two-factor sign-in is off', text: 'Anyone who knows your password can get in. You can turn it on in your account.' },
		key: { title: 'The API key may do more than the app needs', text: (privileges) => `Not needed: ${privileges}` }
	},
	systems: {
		title: 'Waiting OS updates',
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
	apps: { title: 'Waiting app updates', none: 'None, as far as the app knows.', note: 'The app does not know whether they fix vulnerabilities.' },
	backups: {
		title: 'Backups',
		good: (good, all) => `${good} of ${all} services are backed up.`,
		exempt: (services) => `No backup on purpose: ${services}`
	},
	own: {
		title: 'ProxmoxManager itself',
		version: 'Version',
		newest: (version) => `${version}, up to date`,
		newer: (version, newer) => `${version}, ${newer} is available`,
		signIn: 'Sign-in',
		factorOn: 'Password and code from the phone',
		factorOff: 'Password only',
		key: 'API key',
		keyFits: 'Has only the privileges it needs',
		keyMore: 'Has more privileges than it needs',
		agent: (host) => `Update Agent on ${host}`,
		agentStates: { current: 'Up to date', outdated: 'Outdated', missing: 'Not set up', problem: 'Reports a problem', offline: 'Host is offline', checking: 'Being checked', unknown: 'Unknown' }
	},
	list: {
		title: 'The vulnerabilities in detail',
		about: 'The waiting OS updates fix them. Each one is listed once, even if several systems have it.',
		id: 'CVE ID',
		score: 'Score',
		packages: 'Package',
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
		offline: 'Whether there are more vulnerabilities. Not everything could be looked up.',
		exploited: 'Whether vulnerabilities are already exploited. The list could not be loaded.',
		backups: (services) => `Whether these services are backed up: ${services}`,
		logs: (hosts) => `What is in the logs of ${hosts}. The details on backups may be outdated.`,
		always: ['Vulnerabilities that no update fixes yet', 'Whether backups can really be restored', 'Open ports, firewall rules, passwords and settings of your services']
	},
	madeWith: (version) => `Made with ProxmoxManager ${version}. The report is a snapshot and not an independent audit.`
} satisfies Texts['report'];
