import type { Texts } from '../index.ts';
import { pluralOf } from '../plural.ts';

const plural = pluralOf('en');

export default {
	title: 'Tasks',
	status: 'Status',
	running: (count) => plural(count, { one: 'One task is running', other: `${count} tasks are running` }),
	idle: 'Nothing is running',
	failedToday: (count) => `${plural(count, { one: 'One task', other: `${count} tasks` })} failed in the last 24 hours`,
	latest: (task, moment) => `Latest: ${task}, ${moment}`,
	showFailed: 'Show failed',
	recent: 'Recent',
	filterLabel: 'Filter tasks',
	filters: { all: 'All', failed: 'Failed', backups: 'Backups' },
	empty: { all: 'No tasks yet.', failed: 'Nothing has failed recently.', backups: 'No backup has run recently.' },
	states: { running: 'Running', ok: 'Done', warnings: 'Done with warnings', failed: 'Failed' },
	failed: (what) => `Failed: ${what}`,
	since: (span) => `for ${span}`,
	fromProxmox: (message) => `Message from Proxmox: ${message}`,
	log: 'Log',
	logOf: (host) => `Log of ${host}`,
	openService: (service) => `Open ${service}`,
	logEmpty: 'The log is empty.',
	logFailed: 'The log cannot be loaded right now.',
	logLoading: 'Loading log …',
	gone: 'This task no longer exists.',
	names: {
		start: 'Start',
		stop: 'Force stop',
		shutdown: 'Shut down',
		reboot: 'Restart',
		reset: 'Force restart',
		suspend: 'Suspend',
		resume: 'Resume',
		snapshot: 'Create snapshot',
		delsnapshot: 'Delete snapshot',
		rollback: 'Roll back',
		migrate: 'Move to another host',
		create: 'Create',
		restore: 'Restore',
		destroy: 'Delete',
		clone: 'Clone',
		template: 'Convert to template',
		move: 'Move disk'
	},
	special: {
		vzdump: 'Backup',
		aptupdate: 'Refresh package lists',
		startall: 'Start all services',
		stopall: 'Stop all services',
		migrateall: 'Move all services',
		imgdel: 'Delete file',
		imgcopy: 'Copy file',
		download: 'Download',
		srvreload: 'Reload system service',
		srvrestart: 'Restart system service',
		move_volume: 'Move disk',
		resize: 'Enlarge disk'
	},
	reasons: {
		none: 'Proxmox gives no reason.',
		noStart: 'The service could not be started.',
		noShutdown: 'The service did not shut down in time.',
		someBackups: 'Not every service was backed up.'
	}
} satisfies Texts['tasks'];
