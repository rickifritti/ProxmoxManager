import type { Texts } from '../index.ts';

export default {
	title: 'Overview',
	status: 'Status',
	glance: 'At a glance',
	troubled: 'Messages',
	nothingVisible: 'There are no services, or the API token lacks the privilege VM.Audit.',
	summary: {
		running: (count) => `${count} running`,
		starting: (count) => `${count} starting`,
		down: (count) => `${count} down`,
		unknown: (count) => `${count} unknown`,
		off: (count) => `${count} off`
	},
	ring: {
		running: (count, all) => `${count} of ${all} services running`,
		current: (count, all) => `${count} of ${all} services up to date`,
		saved: (count, all) => `${count} of ${all} services backed up`,
		of: (all) => `of ${all}`
	},
	facts: {
		available: 'available',
		saved: 'backed up',
		onHost: (host) => `on ${host}`,
		used: 'used'
	},
	bad: 'Error',
	warning: 'Warning',
	mayBeOff: 'OK to be off',
	noBackup: 'No backup needed',
	updateHelpers: (hosts) => `Update Agent needs an update: ${hosts}`,
	showCommand: 'Show the command to copy',
	scheduled: { app: (result) => `Scheduled updates: ${result}`, os: (result) => `Scheduled OS updates: ${result}` },
	lookAndHide: 'View and dismiss',
	favorites: 'Favorites',
	others: 'Other services',
	switchedOff: 'Switched off',
	hosts: 'Hosts',
	online: 'Online',
	offline: 'Offline',
	newVersion: {
		label: 'New version',
		title: (version) => `ProxmoxManager ${version} is available`,
		current: (version) => `Version ${version} is installed.`,
		helpers: 'The Update Agents need an update afterwards too',
		start: 'Update now'
	}
} satisfies Texts['overview'];
