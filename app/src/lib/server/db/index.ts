import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getConfig } from '../config.ts';

/** Append only. The position in this list is the schema version. */
const migrations = [
	`
	CREATE TABLE users (
		id INTEGER PRIMARY KEY,
		name TEXT NOT NULL UNIQUE,
		password_hash TEXT NOT NULL,
		created_at INTEGER NOT NULL
	) STRICT;
	CREATE TABLE sessions (
		token_hash TEXT PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		csrf_token TEXT NOT NULL,
		expires_at INTEGER NOT NULL
	) STRICT;
	CREATE TABLE login_attempts (
		key TEXT PRIMARY KEY,
		count INTEGER NOT NULL,
		last_at INTEGER NOT NULL,
		locked_until INTEGER NOT NULL DEFAULT 0
	) STRICT;
	CREATE TABLE service_settings (
		vmid INTEGER PRIMARY KEY,
		display_name TEXT,
		icon TEXT,
		link TEXT,
		favorite INTEGER NOT NULL DEFAULT 0,
		may_be_off INTEGER NOT NULL DEFAULT 0
	) STRICT;
	CREATE TABLE app_settings (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	) STRICT;
	`,
	`
	CREATE TABLE turned_off (
		vmid INTEGER PRIMARY KEY,
		at INTEGER NOT NULL
	) STRICT;
	`,
	`
	ALTER TABLE service_settings ADD COLUMN check_url TEXT;
	ALTER TABLE service_settings ADD COLUMN backup_choice TEXT;
	CREATE TABLE web_cache (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL,
		fetched_at INTEGER NOT NULL
	) STRICT;
	CREATE TABLE seen_jobs (
		id TEXT PRIMARY KEY,
		at INTEGER NOT NULL
	) STRICT;
	`
];

export function openDatabase(path: string): DatabaseSync {
	if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
	const db = new DatabaseSync(path);
	if (path !== ':memory:') chmodSync(path, 0o600);
	db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
	const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
	for (let version = row.user_version; version < migrations.length; version++) {
		db.exec(`BEGIN; ${migrations[version]} PRAGMA user_version = ${version + 1}; COMMIT;`);
	}
	return db;
}

let current: DatabaseSync | undefined;

export function getDb(): DatabaseSync {
	current ??= openDatabase(getConfig().databasePath);
	return current;
}
