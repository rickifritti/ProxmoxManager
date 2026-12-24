import type { RunOutcome } from './types.ts';

export const outcomeColor: Record<RunOutcome, string> = {
	ok: 'var(--good)',
	partly: 'var(--warn-fill)',
	failed: 'var(--bad)',
	missed: 'var(--warn-fill)',
	nothing: 'var(--ink-soft)'
};

/** A line that takes on the colour of each mark it passes. Places go from 0 to 1. */
export function beamOf(marks: { color: string; place: number }[]): string {
	const stops = marks.map(({ color, place }) => `${color} ${(place * 100).toFixed(2)}%`);
	return `linear-gradient(to right, ${stops.length > 0 ? stops.join(', ') : 'var(--line), var(--line)'})`;
}
