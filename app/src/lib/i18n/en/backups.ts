import type { Texts } from '../index.ts';
import { pluralOf } from '../plural.ts';

const plural = pluralOf('en');

export default {
	title: 'Backups',
	status: 'Status',
	headline: {
		troubled: (count) => plural(count, { one: 'One service with problems', other: `${count} services with problems` }),
		jobFailed: 'The last backup job failed',
		nothing: 'No services to back up',
		new: (count) => plural(count, { one: 'One new service without a backup yet', other: `${count} new services without a backup yet` }),
		unclear: (count) => plural(count, { one: 'One service is unknown', other: `${count} services are unknown` }),
		good: 'Everything backed up'
	},
	newest: (moment) => `Last backup ${moment}`,
	job: {
		title: (host) => `The backup job on ${host} failed`,
		text: (moment, reason) => `${moment}: ${reason} No service was backed up.`
	},
	unreadable: (hosts) => `Cannot be read right now: the logs of ${hosts}. What you see for them may be out of date.`,
	groups: { troubled: 'With problems', unclear: 'Unknown', new: 'Newly created', good: 'Backed up', exempt: 'No backup needed' },
	lastDays: (days) => `Last ${days} days`,
	running: 'running now',
	lastTry: (moment) => `Last attempt: ${moment}`,
	workedBefore: (moment) => `last success: ${moment}`,
	lastBackup: (moment) => `Last backup: ${moment}`,
	legend: { label: 'One bar per day, today is on the right:', ok: 'successful', failed: 'failed', none: 'no backup found' },
	knows: {
		title: 'What the traffic light shows and what it does not',
		limit: {
			before: (days) => `It turns yellow after ${plural(days, { one: 'one day', other: `${days} days` })} without a backup. You can change this number in the `,
			link: 'settings',
			after: '.'
		},
		lines: [
			'In the first 24 hours, a new container or VM is not reported just because its first backup is still missing. This does not apply to clones and restored backups.',
			'The Update Agent checks about every half hour whether the backup files still exist. Without a current agent, or if a storage cannot be reached, only the logs count.',
			'The app does not check whether a backup can be restored.',
			'Anything more than 90 days before the first use is missing. Proxmox does not keep old logs forever.',
			'A snapshot does not turn it green. It is on the same disk as the service and is lost together with it.'
		]
	},
	states: {
		exempt: 'No backup needed',
		failed: 'Failed',
		unknown: 'Unknown',
		none: 'No backup',
		gone: 'File missing',
		new: 'Newly created',
		checking: 'Checking',
		old: 'Too old',
		good: 'Backed up'
	},
	about: {
		failed: (moment) => `Last attempt: ${moment}, failed`,
		good: (moment) => `Last backup: ${moment}, successful`,
		ago: (duration) => `${duration} ago`,
		gone: (moment) => `Last backup: ${moment}, but the file no longer exists`,
		new: (moment) => `No backup yet. The app only reports this from ${moment}.`,
		exempt: 'Not reported, because you have set it that way.',
		unreadable: 'The host does not provide its logs right now.',
		reading: 'The app is reading the logs.',
		none: 'No backup found yet'
	},
	reasons: {
		noSnapshot: 'This service does not support snapshots, for example because of a mounted folder.',
		aborted: 'The operation was aborted.',
		full: 'The storage is full.',
		locked: 'The service was locked, because something else was running.',
		storage: 'The storage for backups could not be reached.',
		other: 'Proxmox reported an error.'
	},
	days: {
		summary: (days, good, failed, unsure) => `Last ${days} days: successful on ${good}, failed on ${failed}${unsure ? ', the rest is unknown right now' : ''}`,
		unknown: 'unknown right now'
	},
	timeline: {
		label: 'History',
		from: '2 weeks ago',
		today: 'today',
		allGood: (count) => plural(count, { one: 'successful', other: `all ${count} successful` }),
		good: (count) => `${count} successful`,
		failed: (count) => `${count} failed`,
		jobFailed: 'job failed',
		job: (host) => `The job on ${host} failed.`,
		names: (names, more) => `${names} and ${more} more`,
		withoutToday: (services) => `No backup yet today: ${services}`,
		without: (services) => `No backup on that day: ${services}`,
		unsure: (services) => `Unknown right now: ${services}`
	},
	service: {
		running: 'A backup is running.',
		noneBefore: 'The app has not found an older successful backup.',
		workedBefore: (moment) => `Last success: ${moment}`,
		snapshot: (moment) => `Last snapshot: ${moment}`,
		timeUnknown: 'time unknown',
		noSnapshot: 'No snapshot',
		snapshotsUnknown: 'It is unknown right now whether there are snapshots.',
		snapshotFailed: (moment, reason) => `The last attempt failed (${moment}). ${reason}`
	},
	snapshots: {
		title: 'Snapshots of updates',
		before: { app: 'before the app update', os: 'before the OS update' },
		deletedFrom: (moment) => `Will be deleted after ${moment}`,
		hint: (days) => `Tap one to go back to the state before the update. The app deletes it after ${plural(days, { one: 'one day', other: `${days} days` })}.`,
		change: 'Change'
	}
} satisfies Texts['backups'];
