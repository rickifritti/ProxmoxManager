/** Remembers results for a while and shares requests that are already running. Errors are not kept. */
export function cached<Args extends (string | number)[], T>(
	ttlMs: number,
	load: (...args: Args) => Promise<T>
): ((...args: Args) => Promise<T>) & { clear(): void } {
	const entries = new Map<string, { expires: number; value: Promise<T> }>();
	const get = (...args: Args) => {
		const now = Date.now();
		for (const [key, entry] of entries) if (entry.expires <= now) entries.delete(key);

		const key = JSON.stringify(args);
		const hit = entries.get(key);
		if (hit) return hit.value;

		const value = load(...args);
		entries.set(key, { expires: now + ttlMs, value });
		value.catch(() => {
			if (entries.get(key)?.value === value) entries.delete(key);
		});
		return value;
	};
	return Object.assign(get, { clear: () => entries.clear() });
}
