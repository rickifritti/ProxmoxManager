import type { Texts } from '../index.ts';

export default {
	range: 'Time range',
	ranges: { hour: 'Hour', day: 'Day', week: 'Week' },
	cpu: 'CPU',
	ram: 'RAM',
	received: 'Received',
	sent: 'Sent',
	noData: 'no data',
	empty: 'There is no data for this time range.',
	highest: (value) => `Highest value ${value}`,
	about: (title, highest) => `${title}: history, highest value ${highest}`,
	scale: (max) => `Scale up to ${max}`,
	table: 'As a table',
	time: 'Time'
} satisfies Texts['charts'];
