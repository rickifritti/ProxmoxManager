import type { DatabaseSync } from 'node:sqlite';
import type { BackupChoice, ServiceSettings } from '../../types.ts';

interface Row {
	vmid: number;
	display_name: string | null;
	icon: string | null;
	link: string | null;
	favorite: number;
	may_be_off: number;
	check_url: string | null;
}

export const DEFAULT_POOL_LIMIT = 85;
export const DEFAULT_SNAPSHOT_DAYS = 7;

export function getAllServiceSettings(db: DatabaseSync): Map<number, ServiceSettings> {
	const rows = db.prepare('SELECT * FROM service_settings').all() as unknown as Row[];
	return new Map(
		rows.map((row) => [
			row.vmid,
			{
				displayName: row.display_name,
				icon: row.icon,
				link: row.link,
				favorite: row.favorite === 1,
				mayBeOff: row.may_be_off === 1,
				checkUrl: row.check_url
			}
		])
	);
}

export function saveServiceSettings(db: DatabaseSync, vmid: number, s: ServiceSettings): void {
	db.prepare(
		`INSERT INTO service_settings (vmid, display_name, icon, link, favorite, may_be_off, check_url)
		 VALUES (?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT (vmid) DO UPDATE SET display_name = excluded.display_name, icon = excluded.icon,
		 link = excluded.link, favorite = excluded.favorite, may_be_off = excluded.may_be_off,
		 check_url = excluded.check_url`
	).run(vmid, s.displayName, s.icon, s.link, s.favorite ? 1 : 0, s.mayBeOff ? 1 : 0, s.checkUrl);
}

export function setFavorite(db: DatabaseSync, vmid: number, favorite: boolean): void {
	db.prepare(
		`INSERT INTO service_settings (vmid, favorite) VALUES (?, ?)
		 ON CONFLICT (vmid) DO UPDATE SET favorite = excluded.favorite`
	).run(vmid, favorite ? 1 : 0);
}

/** How a service is saved before an update. New services start with a snapshot. */
export function getBackupChoice(db: DatabaseSync, vmid: number): BackupChoice {
	const row = db.prepare('SELECT backup_choice FROM service_settings WHERE vmid = ?').get(vmid) as
		| { backup_choice: BackupChoice | null }
		| undefined;
	return row?.backup_choice ?? 'snapshot';
}

export function setBackupChoice(db: DatabaseSync, vmid: number, choice: BackupChoice): void {
	db.prepare(
		`INSERT INTO service_settings (vmid, backup_choice) VALUES (?, ?)
		 ON CONFLICT (vmid) DO UPDATE SET backup_choice = excluded.backup_choice`
	).run(vmid, choice);
}

function getSetting(db: DatabaseSync, key: string): string | null {
	const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
		| { value: string }
		| undefined;
	return row?.value ?? null;
}

function setSetting(db: DatabaseSync, key: string, value: string): void {
	db.prepare(
		`INSERT INTO app_settings (key, value) VALUES (?, ?)
		 ON CONFLICT (key) DO UPDATE SET value = excluded.value`
	).run(key, value);
}

export const getPoolLimit = (db: DatabaseSync) =>
	Number(getSetting(db, 'pool_limit') ?? DEFAULT_POOL_LIMIT);
export const setPoolLimit = (db: DatabaseSync, percent: number) =>
	setSetting(db, 'pool_limit', String(percent));

/** Where backups before an update go. null: not chosen yet. */
export const getBackupStorage = (db: DatabaseSync) => getSetting(db, 'backup_storage');
export const setBackupStorage = (db: DatabaseSync, name: string) =>
	setSetting(db, 'backup_storage', name);

/** Snapshots made before an update are deleted after this many days. */
export const getSnapshotDays = (db: DatabaseSync) =>
	Number(getSetting(db, 'snapshot_days') ?? DEFAULT_SNAPSHOT_DAYS);
export const setSnapshotDays = (db: DatabaseSync, days: number) =>
	setSetting(db, 'snapshot_days', String(days));
