import type { Texts } from '../index.ts';
import { pluralOf } from '../plural.ts';

const plural = pluralOf('en');
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ordinals = new Intl.PluralRules('en', { type: 'ordinal' });
const ordinal = (day: number) => `${day}${{ one: 'st', two: 'nd', few: 'rd', many: 'th', other: 'th', zero: 'th' }[ordinals.select(day)]}`;

export default {
	title: 'Schedules',
	text: 'Updates that run by themselves.',
	missed: 'Scheduled updates did not start. The reason is below.',
	understood: 'Got it',
	none: 'None created yet.',
	create: 'New schedule',
	weekdays,
	daily: 'Every day',
	weekly: (weekday) => `Every ${weekdays[weekday - 1]}`,
	monthly: (day) => `On the ${ordinal(day)} of every month`,
	dayOfMonth: ordinal,
	all: { app: 'All with updates', os: 'All with OS updates' },
	gone: (vmid) => `Container ${vmid} (no longer exists)`,
	undoes: 'rolls back automatically on failure',
	paused: 'Paused',
	stillWaiting: (reason) => `Still waiting: ${reason}`,
	next: (moment) => `Next run: ${moment}`,
	remove: 'Delete schedule',
	updatesRunning: 'Updates running',
	runNow: 'Run now',
	pause: 'Pause',
	resume: 'Resume',
	edit: 'Edit',
	marksLabel: 'Marks in the history',
	outcomes: { ok: 'Everything updated', partly: 'Not everything updated', failed: 'Failed', nothing: 'Nothing to do', missed: 'Not started' },
	howTitle: 'How it works',
	how: [
		'Containers with no new version or an unknown one are left alone.',
		'“Apps” updates the app in the container, “OS” the Debian or Ubuntu packages below it. The container then restarts if necessary.',
		'If other updates or a backup are running, the schedule waits for up to 2 hours. If it still cannot start, it tries again at the next scheduled time, and the start page tells you.',
		'It only rolls back automatically if you switch that on in the schedule. Otherwise you find the button on the page of the service.',
		'Schedules skip a version that had to be rolled back. They try the next one again.'
	],
	history: {
		title: 'History',
		runs: (count) => plural(count, { one: '1 run', other: `${count} runs` }),
		withProblems: (count) => `${count} with problems`,
		noProblems: 'no problems',
		missed: (count) => `${count} not started`,
		now: 'now',
		from: { daily: '2 weeks ago', weekly: '12 weeks ago', monthly: '1 year ago' },
		to: { daily: 'in 3 days', weekly: 'in 2 weeks', monthly: 'in 2 months' },
		sameVersion: 'Done, same version',
		notUpdated: 'Not updated',
		notStarted: 'Not started',
		last: 'Last run',
		run: 'Run',
		running: 'Running now. The result will appear here.',
		empty: 'No run yet. Afterwards you can see here whether everything worked.'
	},
	form: {
		what: 'What to update',
		howOften: 'How often',
		repeats: { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' },
		weekday: 'Day of the week',
		monthday: 'Day of the month',
		time: 'Time',
		which: 'Which containers',
		all: { app: 'All with updates, including future containers', os: 'All with OS updates, including future containers' },
		some: 'Only certain containers',
		leftOut: 'Left out as long as it is unknown whether there are updates',
		snapshotHint: 'Containers that use a folder of the host get a backup instead.',
		undo: 'Roll back automatically on failure',
		undoHint: 'If the service no longer responds after the update, the app restores the snapshot. Anything added since the snapshot is lost.',
		undoOnlySnapshots: 'This applies to every container that gets a snapshot. The app does not roll back containers with “Backup” or “None”.',
		undoWithout: (services) => `Not possible for: ${services}. They have no address for the health check. You can set it on the page of the service.`,
		noUndo: {
			os: 'So far this only works for apps.',
			backup: 'Only works with “Snapshot”. You restore a backup yourself in Proxmox.',
			none: 'Only works with a snapshot.'
		},
		save: 'Save',
		notSaved: 'Not saved.'
	},
	reasons: {
		appOff: 'The app was not running the whole time.',
		unexpected: 'There was an unexpected error at the start.',
		otherUpdates: 'Other updates were already running.',
		backup: 'A backup was running.',
		noHelper: (hosts) => `The update helper could not be reached: ${hosts}.`,
		problem: (title) => `${title}.`
	},
	started: 'Running now.',
	nothing: (skipped, unknown) =>
		`${skipped.length > 0 ? `Nothing new. Skipped, because the last update did not work: ${skipped.join(', ')}.` : 'Nothing to update.'}${
			unknown > 0 ? ` For ${plural(unknown, { one: '1 container', other: `${unknown} containers` })} it is unknown whether there is an update.` : ''
		}`,
	refused: {
		gone: 'This schedule no longer exists.',
		tooMany: (most) => `More than ${most} schedules are not possible.`,
		notNow: (reason) => `Not possible right now. ${reason}`,
		cannotUpdate: 'The app cannot update one of the selected containers.',
		pickRepeat: 'Choose how often the schedule runs.',
		pickWeekday: 'Choose a day of the week.',
		pickMonthday: 'Choose a day between 1 and 28.',
		pickTime: 'Enter a time, for example 04:00.',
		unknownZone: 'The time zone is unknown.',
		pickBackup: 'Choose how to back up first.',
		pickContainer: 'Select at least one container.'
	}
} satisfies Texts['schedules'];
