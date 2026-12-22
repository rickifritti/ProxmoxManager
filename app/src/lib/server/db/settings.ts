import type { DatabaseSync } from 'node:sqlite';
import type { ServiceSettings } from '../../types.ts';

interface Row {
	vmid: number;
	display_name: string | null;
	icon: string | null;
	link: string | null;
	favorite: number;
	may_be_off: number;
}

export const DEFAULT_POOL_LIMIT = 85;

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
				mayBeOff: row.may_be_off === 1
			}
		])
	);
}

export function saveServiceSettings(db: DatabaseSync, vmid: number, s: ServiceSettings): void {
	db.prepare(
		`INSERT INTO service_settings (vmid, display_name, icon, link, favorite, may_be_off)
		 VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT (vmid) DO UPDATE SET display_name = excluded.display_name, icon = excluded.icon,
		 link = excluded.link, favorite = excluded.favorite, may_be_off = excluded.may_be_off`
	).run(vmid, s.displayName, s.icon, s.link, s.favorite ? 1 : 0, s.mayBeOff ? 1 : 0);
}

export function setFavorite(db: DatabaseSync, vmid: number, favorite: boolean): void {
	db.prepare(
		`INSERT INTO service_settings (vmid, favorite) VALUES (?, ?)
		 ON CONFLICT (vmid) DO UPDATE SET favorite = excluded.favorite`
	).run(vmid, favorite ? 1 : 0);
}

export function getPoolLimit(db: DatabaseSync): number {
	const row = db.prepare("SELECT value FROM app_settings WHERE key = 'pool_limit'").get() as
		| { value: string }
		| undefined;
	return row ? Number(row.value) : DEFAULT_POOL_LIMIT;
}

export function setPoolLimit(db: DatabaseSync, percent: number): void {
	db.prepare(
		`INSERT INTO app_settings (key, value) VALUES ('pool_limit', ?)
		 ON CONFLICT (key) DO UPDATE SET value = excluded.value`
	).run(String(percent));
}
