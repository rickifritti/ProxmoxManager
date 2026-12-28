import type { Texts } from '../index.ts';
import { pluralOf } from '../plural.ts';

const plural = pluralOf('en');

export default {
	title: 'Notifications',
	about: 'You get a message on your phone when there is a problem, even when you are away. This uses the free app ntfy, without an account.',
	demo: 'The demo sends nothing. “Recently sent” shows you what would arrive.',
	good: {
		title: 'Good to know',
		server: 'The messages go through the server ntfy.sh. They contain names, as in “Paperless is not running”, but no passwords or logs.',
		names: 'You can also leave out the names.',
		router: 'You do not have to open anything on your router.'
	},
	preview: { label: 'What the messages look like on the phone', now: 'now', minutes: (count) => `${count} min ago` },
	on: 'Turn on',
	off: 'Turn off',
	setup: {
		first: 'Set up your phone',
		another: 'Set up another device',
		load: 'Get the app “ntfy”',
		loadFrom: 'Free for iPhone and Android. Allow it to send notifications.',
		subscribe: 'Subscribe to this topic',
		paste: 'Tap the plus in ntfy and paste the topic.',
		server: (address) => `Enter ${address} as the server.`,
		secret: 'It is secret: anyone who knows it can read the messages.',
		topic: 'Topic',
		test: 'Test it',
		testAll: 'The message goes to all devices with this topic.',
		testFirst: 'ProxmoxManager only sends messages after this.',
		send: 'Send test message',
		sent: 'Sent. If nothing arrives, compare the topic in ntfy.',
		pretended: 'The demo only pretended to send it.'
	},
	silent: {
		title: 'No push on your iPhone?',
		about: 'If the message is in ntfy but your iPhone stays silent, that is a known problem of ntfy. Try these in order:',
		switches: 'In the iPhone settings for ntfy, turn “Notifications” and “Background App Refresh” off and on again.',
		topic: 'Delete the topic in ntfy and add it again.',
		blocker: 'Allow ntfy.sh in AdGuard or Pi-hole.',
		app: 'Delete ntfy and install it again.',
		then: 'Then lock your iPhone and send a test message.'
	},
	when: 'When you get a message',
	kinds: {
		down: { label: 'Outages', hint: 'A service, a host or Proxmox has been down for 3 minutes' },
		backup: { label: 'Backups', hint: 'Failed or too old' },
		storage: { label: 'Storage', hint: 'A storage or the disk of a service is filling up' },
		update: { label: 'Problems with updates', hint: 'An update has failed or a schedule did not start' },
		newUpdates: { label: 'New updates', hint: 'There is an update for an app or the OS' },
		newVersion: { label: 'New version of ProxmoxManager', hint: 'Once per version' },
		scheduleOk: { label: 'Schedule finished', hint: 'All scheduled updates have worked' }
	},
	look: 'What it looks like',
	options: {
		language: { label: 'Language', hint: 'Applies to all devices with this topic' },
		recovered: { label: 'Also tell me when something is fixed', hint: 'Otherwise you hear about each problem only once' },
		neutral: { label: 'Leave out names', hint: 'It then only says “1 service with problems”' },
		link: { label: 'Tapping opens ProxmoxManager', hint: 'Only works in your home network or with a VPN. The address of this page is sent along for this' }
	},
	quiet: { title: 'Quiet hours', label: 'Stay silent at night', hint: 'What is still open then arrives afterwards in one message', from: 'From', to: 'To' },
	server: { title: 'Your own ntfy server', hint: 'Only if you run one yourself. Test again afterwards.', label: 'Address of the ntfy server' },
	save: 'Save',
	saved: 'Saved.',
	log: { title: 'Recently sent', empty: 'Nothing yet.', notSent: (reason) => `Not sent. ${reason}` },
	limits: { title: 'Limits', text: 'If the host with ProxmoxManager or your internet at home goes down, no message is sent.' },
	renew: 'Create a new topic',
	confirmRenew: 'The old topic then no longer gets any messages. You have to subscribe to the new one in ntfy.',
	refused: {
		language: 'This language does not exist.',
		server: 'The server must look like this: https://ntfy.sh',
		quiet: 'Enter two times for the quiet hours, for example 22:00 and 07:00.',
		sameTime: 'The quiet hours start and end at the same time.'
	},
	failed: {
		unreachable: 'The ntfy server cannot be reached. Check whether ProxmoxManager has internet access.',
		tooMany: 'The ntfy server does not accept any more right now because there were too many messages.',
		login: 'The ntfy server requires a login. ProxmoxManager does not support that.',
		rejected: (status) => `The ntfy server rejected the message (error ${status}).`,
		other: 'There was an unexpected error while sending.'
	},
	push: {
		test: { title: 'Test message', text: 'It works. From now on you get a message when there is a problem.' },
		newUpdates: (count) => plural(count, { one: 'An update is available', other: `${count} updates are available` }),
		news: 'There is something new',
		more: (count) => `and ${count} more`,
		fixed: { title: (problem) => `Fixed: ${problem}`, text: 'Everything is fine again.' },
		noConnection: 'ProxmoxManager cannot see right now how your services are doing.',
		backupFailed: (service) => `${service}: backup failed`,
		noBackup: (service) => `${service}: no backup yet`,
		oldBackup: (service) => `${service}: backup too old`,
		noOlderBackup: 'The app has not found an older backup.',
		olderBackup: 'An older backup worked.',
		newVersion: (name, version) => `${name} ${version} is available`,
		installed: (version) => `Version ${version} is installed.`,
		agentsToo: 'The Update Agents then need an update too.',
		osUpdate: (service) => `${service}: OS update available`,
		packages: (count) => plural(count, { one: '1 package is waiting.', other: `${count} packages are waiting.` }),
		scheduleDone: 'Scheduled updates are done',
		scheduleFailed: 'Scheduled updates: not everything worked',
		rolledBack: (service) => `${service}: update did not work, the old version is running again`,
		oldVersionRuns: (service) => `${service} (the old version is running again)`,
		notWorked: (names) => `Did not work: ${names}.`
	}
} satisfies Texts['notify'];
