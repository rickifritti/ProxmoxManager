import type { Texts } from '../index.ts';
import { pluralOf } from '../plural.ts';

const plural = pluralOf('en');

export default {
	unknown: 'unknown',
	percent: (number) => `${number}%`,
	duration: {
		days: (count) => `${count} days`,
		hours: (count) => `${count} hours`,
		minutes: (count) => `${count} minutes`,
		now: 'just now'
	},
	span: {
		seconds: (count) => `${count} sec`,
		minutes: (count) => `${count} min`,
		hours: (hours, minutes) => `${hours} hr ${minutes} min`
	},
	today: 'Today',
	yesterday: 'Yesterday',
	todayAt: (time) => `today, ${time}`,
	yesterdayAt: (time) => `yesterday, ${time}`,
	container: 'Container',
	vm: 'VM',
	more: (count) => `${count} more`,
	services: (count) => plural(count, { one: '1 service', other: `${count} services` }),
	close: 'Close',
	cancel: 'Cancel',
	apply: 'Apply',
	later: 'Later',
	original: 'Original message',
	retry: 'Try again',
	checking: 'Checking …',
	noConnection: 'No connection',
	errorPage: {
		title: 'Error',
		notFound: 'Nothing here',
		failed: 'An error has occurred',
		noPage: 'This page does not exist.',
		home: 'Go to overview'
	},
	failure: {
		inApp: 'Something went wrong in the app.',
		badRequest: 'Invalid request. Reload the page and try again.',
		noAddress: 'This address does not exist.',
		tooLarge: 'The request is too large.',
		reload: 'That did not work. Reload the page and try again.',
		offline: 'The app cannot be reached right now. Check your connection.'
	}
} satisfies Texts['general'];
