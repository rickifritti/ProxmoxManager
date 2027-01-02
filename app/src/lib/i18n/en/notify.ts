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
	on: 'Turn on ntfy',
	off: 'Turn off ntfy',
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
		testFirst: 'Undryx Server only sends messages after this.',
		send: 'Send test message',
		sent: 'Sent. If nothing arrives, compare the topic in ntfy.',
		pretended: 'The demo did not send anything.'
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
	phone: {
		title: 'iPhone app',
		about: 'See undryx.com to find out whether the app is in the App Store yet. It gets notifications directly, without ntfy.',
		empty: 'No iPhone yet. Turn on notifications in the app under “Settings” > “Notifications”.',
		relay: 'They are encrypted, only your iPhone can read them.',
		since: (day) => `Turned on: ${day}`,
		remove: 'Remove',
		key: {
			title: 'Key from Apple',
			about: 'Apple only accepts the messages with it. You get it from the person who has published the app. In their developer account it is under “Keys”.',
			file: 'Contents of the file AuthKey_….p8',
			keyId: 'Key ID',
			teamId: 'Team ID',
			save: 'Save key',
			saved: (id) => `The key ${id} is set up.`,
			remove: 'Remove key',
			confirmRemove: 'Without the key, no more messages arrive in the iPhone app.'
		},
		ownKey: {
			title: 'Your own key from Apple',
			about: 'Only needed if you build the app yourself with your own developer account. The messages then go straight to Apple, where they can be read.',
			confirmRemove: 'An app that you have built yourself then gets no more messages.'
		},
		refused: {
			key: 'This is not a key from Apple. Copy everything in the .p8 file, including the lines with BEGIN and END.',
			ids: 'Key ID and Team ID have 10 characters each, for example AB12CD34EF.',
			phone: 'This iPhone did not send a valid address for messages.'
		},
		failed: {
			noKey: 'The key from Apple is still missing on the server. Enter it in the browser under “Settings” > “iPhone app”.',
			nobody: 'No iPhone has turned on the messages.',
			gone: 'The iPhone no longer accepts messages. Turn them on again in the app.',
			tooMany: 'Apple does not accept any more right now because there were too many messages.',
			otherApp: 'The key from Apple does not belong to this app.',
			key: 'Apple rejects the key. Check Key ID and Team ID, and whether the clock of the server is right.',
			rejected: (code) => `Apple rejected the message (${code}).`,
			unreachable: 'Apple cannot be reached. Check whether Undryx Server has internet access.',
			oldApp: 'The iPhone app is too old. Update it and turn on the messages again.',
			ownApp: 'This app was built by someone themselves. The server needs the key from their developer account for it.',
			slower: 'There were too many messages. It works again in an hour.',
			noRelay: 'The service for messages to the iPhone app cannot be reached. Check whether Undryx Server has internet access.',
			relay: (status) => `The service for messages to the iPhone app has a problem right now (error ${status}).`
		}
	},
	when: 'When you get a message',
	kinds: {
		down: { label: 'Outages', hint: 'A service, a host or Proxmox has been down for 3 minutes' },
		backup: { label: 'Backups', hint: 'Failed or too old' },
		storage: { label: 'Storage', hint: 'A storage or the disk of a service is filling up' },
		update: { label: 'Problems with updates', hint: 'An update has failed or a schedule did not start' },
		exploited: { label: 'Exploited vulnerabilities (only with the expert view)', hint: 'Attackers already exploit a vulnerability in a service or host, and an update that fixes it is waiting' },
		newUpdates: { label: 'New updates', hint: 'There is an update for an app or the OS' },
		newVersion: { label: 'New version of Undryx Server', hint: 'Once per version' },
		scheduleOk: { label: 'Schedule finished', hint: 'All scheduled updates were successful' }
	},
	look: 'What it looks like',
	options: {
		language: { label: 'Language', hint: 'Applies to all devices' },
		recovered: { label: 'Also report when a problem is fixed', hint: 'Otherwise each problem is only reported once' },
		neutral: { label: 'Leave out names', hint: 'It then only says “1 service with problems”' },
		link: { label: 'Tapping opens Undryx Server', hint: 'Only works in your home network or with a VPN. The address of this page is sent along for this' }
	},
	quiet: { title: 'Quiet hours', label: 'No messages at night', hint: 'Anything still open is sent in one message afterwards', from: 'From', to: 'To' },
	server: { title: 'Your own ntfy server', hint: 'Only if you run one yourself. Test again afterwards.', label: 'Address of the ntfy server' },
	save: 'Save',
	saved: 'Saved.',
	log: { title: 'Recently sent', empty: 'Nothing yet.', notSent: (reason) => `Not sent. ${reason}`, partly: (reason) => `Only some got it. ${reason}` },
	limits: { title: 'Limits', text: 'If the host with Undryx Server or your internet at home goes down, no message is sent.' },
	renew: 'Create a new topic',
	confirmRenew: 'The old topic then no longer gets any messages. You have to subscribe to the new one in ntfy.',
	refused: {
		language: 'This language does not exist.',
		expert: 'First turn on the expert view in the browser, under “Settings”. You can then turn on the message about exploited vulnerabilities there.',
		server: 'The server must look like this: https://ntfy.sh',
		ownAddress: 'This address leads to the container of Undryx Server itself. Enter the address of your ntfy server in the home network or on the internet.',
		quiet: 'Enter two times for the quiet hours, for example 22:00 and 07:00.',
		sameTime: 'The quiet hours start and end at the same time.'
	},
	failed: {
		unreachable: 'The ntfy server cannot be reached. Check whether Undryx Server has internet access.',
		tooMany: 'The ntfy server does not accept any more right now because there were too many messages.',
		login: 'The ntfy server requires a login. Undryx Server does not support that.',
		rejected: (status) => `The ntfy server rejected the message (error ${status}).`,
		other: 'There was an unexpected error while sending.'
	},
	push: {
		test: { title: 'Test message', text: 'The connection works. From now on you get a message when there is a problem.' },
		newUpdates: (count) => plural(count, { one: 'An update is available', other: `${count} updates are available` }),
		news: 'New messages',
		more: (count) => `and ${count} more`,
		fixed: { title: (problem) => `Fixed: ${problem}`, text: 'Everything is fine again.' },
		noConnection: 'Undryx Server cannot read the state of your services right now.',
		backupFailed: (service) => `${service}: backup failed`,
		noBackup: (service) => `${service}: no backup yet`,
		goneBackup: (service) => `${service}: backup file missing`,
		oldBackup: (service) => `${service}: backup too old`,
		noOlderBackup: 'The app has not found an older backup.',
		olderBackup: 'An older backup was successful.',
		newVersion: (name, version) => `${name} ${version} is available`,
		installed: (version) => `Version ${version} is installed.`,
		agentsToo: 'The Update Agents then need an update too.',
		osUpdate: (service) => `${service}: OS update available`,
		packages: (count) => plural(count, { one: '1 package is waiting.', other: `${count} packages are waiting.` }),
		exploited: (name, hole) => `${name}: ${hole} is already exploited`,
		closedByApp: 'The waiting update of the app fixes it. Please update soon.',
		closedByOs: (where) => `The vulnerability is in ${where}. The waiting OS update fixes it. Please update soon.`,
		closedByHost: (where) => `The vulnerability is in ${where}. The waiting update of the host fixes it. Please update soon.`,
		scheduleDone: 'Scheduled updates are done',
		scheduleFailed: 'Scheduled updates: not all successful',
		rolledBack: (service) => `${service}: update failed, the old version is running again`,
		oldVersionRuns: (service) => `${service} (the old version is running again)`,
		notWorked: (names) => `Affected: ${names}.`
	}
} satisfies Texts['notify'];
