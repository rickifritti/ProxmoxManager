import type { HistoryRange } from './types.ts';

export const ranges: { id: HistoryRange; slug: string }[] = [
	{ id: 'hour', slug: 'stunde' },
	{ id: 'day', slug: 'tag' },
	{ id: 'week', slug: 'woche' }
];

export const readRange = (url: URL): HistoryRange =>
	ranges.find((range) => range.slug === url.searchParams.get('zeitraum'))?.id ?? 'day';
