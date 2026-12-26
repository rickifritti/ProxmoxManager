import { axisOf, outcomeOf } from '../../schedule-axis.ts';
import { nextRun } from '../../schedules.ts';
import { keep, type Kept } from '../../i18n/kept.ts';
import type { BulkItem, UpdateKind } from '../../types.ts';
import { resultOf } from '../../updates.ts';
import type { KeptRunItem, Schedules } from './schedules.ts';

const item = (vmid: number, title: string, from: string, to: string, packages: number): KeptRunItem => ({
	vmid, title, state: 'done', change: { from, to }, packages, restarted: packages > 10, problem: null
});
const failing = (vmid: number, title: string, state: BulkItem['state'], problem: Kept): KeptRunItem => ({ vmid, title, state, change: null, problem });

/** Newest first. It shows every way a run can end. */
const past: (KeptRunItem[] | 'nothing' | 'missed')[] = [
	[item(202, 'Immich', '2.3.0', '2.3.1', 22), item(203, 'Mealie', '3.6.0', '3.6.1', 6)],
	'nothing',
	[item(201, 'Paperless', '2.20.0', '2.20.1', 9), failing(105, 'Grafana', 'rolled_back', keep((texts) => texts.helper.codes.rolled_back.title))],
	[item(103, 'Vaultwarden', '1.34.2', '1.34.3', 4)],
	'missed',
	[item(203, 'Mealie', '3.5.0', '3.6.0', 5), item(202, 'Immich', '2.2.3', '2.3.0', 11), item(205, 'Uptime Kuma', '2.0.0', '2.0.1', 3)],
	[failing(102, 'Nginx Proxy Manager', 'failed', keep((texts) => texts.helper.codes.update_failed.title)), item(105, 'Grafana', '12.2.1', '12.3.0', 7)],
	'nothing',
	[item(201, 'Paperless', '2.19.6', '2.20.0', 8)],
	[item(202, 'Immich', '2.2.2', '2.2.3', 12)],
	'nothing',
	[item(103, 'Vaultwarden', '1.34.1', '1.34.2', 5)]
];
/** An update of the system has no version, one of an app has no packages. */
const fit = (kind: UpdateKind) => ({ packages, restarted, ...rest }: KeptRunItem): KeptRunItem =>
	kind === 'os' ? { ...rest, change: null, ...(packages === undefined ? {} : { packages, restarted }) } : rest;

/** Makes up a past for each schedule of the demo. */
export function addDemoRuns(schedules: Pick<Schedules, 'list' | 'addRun'>): void {
	const now = Math.floor(Date.now() / 1000);
	for (const schedule of schedules.list()) {
		const times: number[] = [];
		for (let at = nextRun(schedule, now - axisOf[schedule.repeat].past); at < now; at = nextRun(schedule, at)) times.push(at);
		times.reverse().forEach((at, index) => {
			const entry = past[index % past.length]!;
			if (entry === 'nothing') schedules.addRun(schedule.id, { at, outcome: 'nothing', text: keep((texts) => texts.schedules.nothing([], 0)), items: [] });
			else if (entry === 'missed') schedules.addRun(schedule.id, { at, outcome: 'missed', text: keep((texts) => texts.schedules.reasons.backup), items: [] });
			else schedules.addRun(schedule.id, { at, outcome: outcomeOf(entry), text: keep(resultOf(entry)), items: entry.map(fit(schedule.kind)) });
		});
	}
}
