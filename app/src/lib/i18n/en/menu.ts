import type { Texts } from '../index.ts';

export default {
	label: 'Main menu',
	overview: 'Overview',
	updates: 'Updates',
	schedules: 'Schedules',
	backups: 'Backups',
	tasks: 'Tasks',
	storage: 'Storage',
	network: 'Network',
	settings: 'Settings',
	account: 'Account',
	report: 'Security report',
	tasksRunning: (count) => `${count} running`,
	runActive: 'a run is active',
	demo: {
		label: 'Demo',
		show: 'Show',
		scenarios: {
			problems: 'Several problems',
			healthy: 'Everything running',
			'node-offline': 'One host offline',
			unreachable: 'Proxmox unreachable',
			'no-helper': 'Without Update Agent',
			'old-helper': 'Outdated Update Agent',
			'wrong-token': 'Update Agent with wrong token'
		}
	},
	search: {
		button: 'Search',
		title: 'Search',
		label: 'Search for a service or action',
		placeholder: 'e.g. “restart jelly”',
		key: 'Ctrl K',
		results: 'Results',
		nothing: 'Nothing found.',
		page: 'Page',
		action: 'Action',
		host: 'Host',
		newTab: 'New tab',
		update: 'Update',
		updateReady: 'Update available',
		words: {
			overview: 'start home dashboard',
			updates: 'all bulk upgrade several',
			schedules: 'automatic planned nightly cron updates',
			backups: 'snapshot vzdump restore',
			tasks: 'log history jobs',
			storage: 'disk drive pool space',
			network: 'ip address mac vlan bridge lan',
			settings: 'dark light theme preferences notifications ntfy push phone iphone language',
			report: 'pdf print security vulnerabilities cve export',
			account: 'sign out logout password user profile 2fa two factor authenticator devices login',
			host: 'host node server proxmox network cpu ram',
			update: 'update upgrade',
			start: 'on power boot turn',
			reboot: 'reboot',
			shutdown: 'off power turn halt',
			stop: 'off kill force'
		}
	}
} satisfies Texts['menu'];
