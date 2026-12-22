import type { Forecast, StoragePoint } from '../../types.ts';

const DAY = 86_400;
/** Less than this says nothing about the weeks to come. */
const MIN_DAYS = 5;
const HORIZON_DAYS = 365;

/**
 * Follows the trend of the last weeks. It uses the median of the growth between
 * all pairs of days, so a single big change, such as a deleted backup, hardly counts.
 */
export function forecast(points: StoragePoint[], used: number | null, size: number | null): Forecast {
	if (used === null || !size) return { kind: 'unknown' };
	const days = [...Map.groupBy(points, (point) => Math.floor(point.time / DAY))]
		.map(([day, group]) => ({ day, used: group.reduce((sum, point) => sum + point.used, 0) / group.length }))
		.sort((a, b) => a.day - b.day);
	const [first, last] = [days[0], days.at(-1)];
	if (!first || !last || days.length < MIN_DAYS || last.day - first.day < MIN_DAYS) return { kind: 'unknown' };

	const slopes = days
		.flatMap((from, i) => days.slice(i + 1).map((to) => (to.used - from.used) / (to.day - from.day)))
		.sort((a, b) => a - b);
	const perDay = slopes[Math.floor(slopes.length / 2)]!;
	if (perDay <= 0) return { kind: 'steady' };
	const left = Math.max(0, (size - used) / perDay);
	return left > HORIZON_DAYS ? { kind: 'steady' } : { kind: 'full', days: Math.round(left) };
}
