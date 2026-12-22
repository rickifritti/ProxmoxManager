import type { HistoryRange } from './types.ts';

export const ranges: { id: HistoryRange; slug: string; label: string }[] = [
	{ id: 'hour', slug: 'stunde', label: 'Stunde' },
	{ id: 'day', slug: 'tag', label: 'Tag' },
	{ id: 'week', slug: 'woche', label: 'Woche' }
];

export const readRange = (url: URL): HistoryRange =>
	ranges.find((range) => range.slug === url.searchParams.get('zeitraum'))?.id ?? 'day';
