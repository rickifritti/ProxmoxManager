import type { Texts } from '../index.ts';

export default {
	title: 'Storage',
	status: 'Status',
	headline: {
		low: (host) => `${host} is running low on storage`,
		unread: (hosts) => `Cannot be read right now: ${hosts}`,
		none: 'No thin pools found',
		good: 'Enough space for your services'
	},
	aboutMeta: 'This is about the metadata.',
	free: (size) => `${size} left.`,
	freeOn: (host, size) => `${size} left on ${host}.`,
	pools: 'Thin pools',
	offline: 'The host is offline, so its usage is unknown.',
	unreadable: 'The usage cannot be read.',
	noPool: 'There is no thin pool here.',
	data: 'Data',
	meta: 'Metadata',
	freeOf: (free, size) => `${free} free of ${size}`,
	usedOf: (used, size) => `${used} of ${size}`,
	hint: (limit) => `This is where the services are stored. The overview warns you from ${limit}. The forecast follows the trend of the last 30 days.`,
	others: 'Other storage',
	allHosts: 'all hosts',
	unavailable: 'Not available right now',
	almostFull: 'Almost full',
	usedShare: (name, share) => `${name}: ${share} used`,
	forecast: {
		unknown: 'Not enough data for a forecast yet.',
		steady: 'Not expected to fill up in the next 12 months.',
		tomorrow: 'Expected to be full tomorrow if this continues.',
		days: (count) => `Full in about ${count} days if this continues.`,
		weeks: (count) => `Full in about ${count} weeks if this continues.`,
		months: (count) => `Full in about ${count} months if this continues.`
	}
} satisfies Texts['storage'];
