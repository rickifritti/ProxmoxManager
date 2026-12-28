import type { Texts } from '../index.ts';

export default {
	version: (version) => `Version ${version}`,
	available: (version) => `${version} is available`,
	checked: (moment) => `Up to date, checked ${moment}`,
	unchecked: 'Not checked yet',
	check: 'Check now',
	show: 'View update',
	beta: {
		label: 'Get beta versions',
		hint: 'Test new versions before they are released',
		stays: (version) => `${version} stays installed until a newer regular version is released`,
		title: 'Get beta versions?',
		points: [
			'Beta versions are meant for testing and can contain errors.',
			'There is no button to go back to an older version. Even if you turn this off again, a beta stays installed until a newer regular version is released.',
			'A beta is never installed automatically. You start every update yourself.'
		],
		turnOn: 'Turn on'
	},
	steps: { download: 'Download', backup: 'Back up', restart: 'Restart', verify: 'Check' },
	stepBack: 'Restore the old version',
	marks: { done: 'Done:', now: 'Running:', failed: 'Failed:' },
	finished: (version) => `Done, version ${version} is running`,
	helpersLeft: 'Now update the Update Agents on the hosts as well.',
	showCommands: 'Show commands',
	nothingLeft: 'No further steps are needed.',
	next: 'Continue',
	failed: 'The update failed',
	updatingTo: (version) => `Updating to ${version}`,
	lost: 'The app no longer responds. To see why, run this in the console of the container:',
	goingBack: 'The new version does not start. The old one is being restored.',
	away: 'The app is restarting and will be back in a moment.',
	keepOpen: 'Keep this window open. The app will be unreachable for a short time.',
	reload: 'Reload page',
	whatsNew: (version) => `Version ${version} is installed. This is new:`,
	changes: 'Changes',
	newHelper: 'New Update Agent',
	noNotes: 'No description.',
	afterwards: { title: 'One more step is needed afterwards:', text: 'Update the agent on every host. The app shows you the command.' },
	lastTry: (message) => `Last attempt: ${message}`,
	about: 'Takes about a minute. The database is backed up first. If the new version does not start, the old one is restored automatically.',
	start: 'Update now',
	starting: 'Starting …',
	byHand: 'Enter this in the console of the container:',
	command: 'Command',
	current: 'ProxmoxManager is up to date',
	refused: {
		noRelease: 'This is not a release that can be updated.',
		busy: 'Containers are still being updated. Wait until they are done.',
		onlyConsole: 'Here this only works in the console of the container, with “update”.',
		nothingNew: 'There is no newer version right now.',
		running: 'The update is already running.',
		github: 'GitHub cannot be reached right now. Try again later.'
	},
	problems: {
		unknown: 'Enter “update” in the console of the container to see the cause.',
		notStarted: 'The update did not start. Enter “update” in the console of the container to see the cause.',
		interrupted: 'The update was interrupted. Enter “update” in the console of the container to see the cause.'
	},
	container: {
		unknownVersion: (version) => `Unknown version: ${version}`,
		noRelease: 'There is no matching release on GitHub, or the project is not public.',
		limit: 'GitHub is not accepting any more requests right now. Try again in an hour.',
		github: (status) => `GitHub responds with ${status}.`,
		repo: (folder) => `${folder}/repo is not valid.`,
		tag: (tag) => `The latest release has no valid version: ${tag}`,
		signature: 'The signature is missing or wrong. Nothing was changed.',
		checksum: 'The checksum is wrong. Nothing was changed.',
		content: 'The package contains a different version. Nothing was changed.',
		back: (version, cause) => `The update failed, version ${version} is running again. Cause: ${cause}. For details: journalctl -u proxmoxmanager -n 50`,
		answer: (status) => `response ${status}`,
		noAnswer: 'no response'
	}
} satisfies Texts['version'];
