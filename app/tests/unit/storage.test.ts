import { describe, expect, it } from 'vitest';
import { fullestPool, poolShare } from '../../src/lib/storage.ts';
import type { ThinPool } from '../../src/lib/types.ts';

const pool = (node: string, used: number, metaUsed = 0): ThinPool => ({ node, vg: 'pve', name: 'data', size: 100, used, metaSize: 10, metaUsed });

describe('Thin-Pools', () => {
	it('zählt, was voller ist: Daten oder Metadaten', () => {
		expect(poolShare(pool('a', 40, 2))).toEqual({ share: 0.4, meta: false });
		expect(poolShare(pool('a', 40, 9))).toEqual({ share: 0.9, meta: true });
		expect(poolShare({ ...pool('a', 0), size: 0, metaSize: 0 })).toEqual({ share: 0, meta: false });
	});
	it('findet den vollsten', () => {
		expect(fullestPool([pool('a', 40), pool('b', 30, 9), pool('c', 80)])?.node).toBe('b');
		expect(fullestPool([])).toBeNull();
	});
});
