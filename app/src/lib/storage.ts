import type { ThinPool } from './types.ts';

/** From here on a pool counts as nearly full, whatever limit the user has set. */
export const POOL_BAD = 0.95;

const part = (used: number, size: number) => (size > 0 ? used / size : 0);

/** How full a pool is, 0..1. It fails when either its data or its metadata are full, so the higher one counts. */
export function poolShare(pool: ThinPool): { share: number; meta: boolean } {
	const data = part(pool.used, pool.size);
	const meta = part(pool.metaUsed, pool.metaSize);
	return { share: Math.max(data, meta), meta: meta > data };
}

export const fullestPool = (pools: ThinPool[]): ThinPool | null =>
	pools.reduce<ThinPool | null>((top, pool) => (top && poolShare(top).share >= poolShare(pool).share ? top : pool), null);
