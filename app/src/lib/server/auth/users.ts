import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './password.ts';

/** Creates the user or replaces the password. Existing sessions of the user end, a second factor stays. */
export async function setPassword(db: DatabaseSync, name: string, password: string): Promise<void> {
	const hash = await hashPassword(password);
	db.prepare(
		`INSERT INTO users (name, password_hash, created_at) VALUES (?, ?, ?)
		 ON CONFLICT (name) DO UPDATE SET password_hash = excluded.password_hash`
	).run(name, hash, Date.now());
	for (const table of ['sessions', 'pending_logins']) {
		db.prepare(`DELETE FROM ${table} WHERE user_id = (SELECT id FROM users WHERE name = ?)`).run(name);
	}
}

export function hasUsers(db: DatabaseSync): boolean {
	return db.prepare('SELECT 1 FROM users LIMIT 1').get() !== undefined;
}
