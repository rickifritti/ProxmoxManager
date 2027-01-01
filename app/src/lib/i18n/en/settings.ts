import type { Texts } from '../index.ts';

export default {
	title: 'Settings',
	device: 'Display on this device',
	language: 'Language',
	languageAuto: 'Automatic',
	languageHint: 'Automatic uses the language of the browser',
	colors: 'Colors',
	themes: { auto: 'Automatic', light: 'Light', dark: 'Dark, orange', green: 'Dark, green', blue: 'Dark, blue', violet: 'Dark, violet' },
	tech: { label: 'Technical view', hint: 'Shows more values, for example CPU and RAM on the cards' },
	expert: { label: 'Expert view', hint: 'Shows which vulnerabilities updates fix. For this, package names and versions are sent to OSV.dev, and the names of the apps to GitHub.' },
	expertPush: 'If you turn it off, you also no longer get a push for exploited vulnerabilities.',
	setup: 'Setup',
	notifications: { title: 'Notifications', off: 'Off', on: 'On', unfinished: 'Setup not finished yet' },
	helpers: {
		title: 'Update Agent',
		commands: 'Commands to install and update it',
		outdated: (count) => `${count} to update`,
		missing: (count) => `${count} not set up`,
		problem: (count) => `${count} with a problem`,
		offline: (count) => `${count} offline`,
		current: 'Up to date on all hosts'
	},
	report: 'Security',
	limits: 'Limits',
	percentUnit: '%',
	daysUnit: 'days',
	poolLimit: { label: 'Storage is low from', hint: 'The app then warns you and starts no updates', wrong: 'The limit must be between 50 and 95 percent.' },
	backupDays: { label: 'Backup is too old after', hint: 'The backup light then turns yellow' },
	snapshotDays: { label: 'Delete update snapshots after', hint: 'Your own snapshots are always kept' },
	wrongDays: 'Choose between 1 and 90 days.',
	saved: 'Saved.',
	notSaved: (reason) => `Not saved. ${reason}`,
	access: 'Access',
	certificate: {
		title: 'Fix the browser warning',
		text: 'Optional, once per device. After that the connection counts as secure.',
		devices: {
			Mac: 'Double-click the file, open “Undryx Server CA” in Keychain Access (“ProxmoxManager CA” in older installations) and set “Trust” to “Always Trust”.',
			Windows: 'Double-click the file and choose “Install Certificate”. Pick the store “Trusted Root Certification Authorities”, not the automatic choice.',
			iPhone: 'Download it in Safari and install the profile in Settings. Then switch it on under General, About, Certificate Trust Settings.',
			Android: 'Download it, search the settings for “CA certificate”, choose “Install anyway” and open the file.'
		},
		load: 'Download certificate'
	}
} satisfies Texts['settings'];
