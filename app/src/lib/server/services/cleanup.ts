import type { Guest, HelperJob, Snapshot } from '../../types.ts';
import { HelperError } from '../helper/source.ts';
import type { KeptJob, Updates } from './updates.ts';

const DAY = 86_400;
/** After a failure, the same snapshot is left alone for a while. */
const RETRY_AFTER = 6 * 3600;

/** Updates whose snapshot may still exist, newest first. Only the helper's own records count. */
export const withSnapshot = <J extends HelperJob>(jobs: J[]): J[] =>
	jobs
		.filter((job) => job.type === 'update' && job.snapshot !== null && !job.snapshotDeleted)
		.sort((a, b) => b.startedAt - a.startedAt);

/**
 * Chooses the updates of one container whose snapshot can go: all but the
 * newest one that exists, and that one too once it is too old. Snapshots that
 * somebody else deleted are included, so that the helper forgets them.
 */
export function dueForCleanup<J extends HelperJob>(jobs: J[], snapshots: Pick<Snapshot, 'name'>[], days: number, now: number): J[] {
	const existing = new Set(snapshots.map((snapshot) => snapshot.name));
	const known = withSnapshot(jobs);
	const newest = known.find((job) => existing.has(job.snapshot!));
	return known.filter((job) => {
		if (job === newest && now - job.startedAt < days * DAY) return false;
		const lastTry = jobs.find((entry) => entry.type === 'cleanup' && entry.target === job.id);
		return !lastTry || lastTry.state === 'done' || now - (lastTry.endedAt ?? now) >= RETRY_AFTER;
	});
}

export interface CleanupDeps {
	updates: Pick<Updates, 'fetchJobs' | 'send'>;
	/** Read fresh from Proxmox, never from a cache */
	snapshots: (guest: Guest) => Promise<Snapshot[]>;
	ownVmid: number | null;
}

/**
 * Orders at most one deletion per host, because a helper does one job at a time.
 * Returns true if there may be more to do soon.
 */
export async function tidyUp({ updates, snapshots, ownVmid }: CleanupDeps, guests: Guest[], days: number): Promise<boolean> {
	const byNode = Map.groupBy(guests, (guest) => guest.node);
	const results = await Promise.all(
		[...byNode].map(async ([node, onNode]) => {
			// Tidying up is never urgent. Whatever fails here is tried again in the next round.
			const jobs = await updates.fetchJobs(node).catch(() => [] as KeptJob[]);
			const busy = jobs.some((job) => job.state === 'running');
			for (const guest of onNode) {
				const own = jobs.filter((job) => job.vmid === guest.vmid);
				if (guest.vmid === ownVmid || guest.lock || withSnapshot(own).length === 0) continue;
				try {
					const [first] = dueForCleanup(own, await snapshots(guest), days, Math.floor(Date.now() / 1000));
					if (!first) continue;
					if (!busy) await updates.send(node, { type: 'cleanup', vmid: guest.vmid, job: first.id });
					return true;
				} catch (error) {
					// One container with a problem must not keep the others from being tidied up.
					if (error instanceof HelperError && error.code === 'busy') return true;
				}
			}
			return false;
		})
	);
	return results.includes(true);
}
