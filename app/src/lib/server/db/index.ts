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
	`,
	`
	CREATE TABLE bulk_runs (
		id TEXT PRIMARY KEY,
		on_error TEXT NOT NULL,
		cancelled INTEGER NOT NULL DEFAULT 0,
		started_at INTEGER NOT NULL,
		ended_at INTEGER,
		dismissed INTEGER NOT NULL DEFAULT 0
	) STRICT;
	-- Never two runs at once
	CREATE UNIQUE INDEX one_active_run ON bulk_runs ((1)) WHERE ended_at IS NULL;
	CREATE TABLE bulk_items (
		run_id TEXT NOT NULL REFERENCES bulk_runs(id) ON DELETE CASCADE,
		position INTEGER NOT NULL,
		vmid INTEGER NOT NULL,
		title TEXT NOT NULL,
		backup TEXT NOT NULL,
		ref TEXT NOT NULL UNIQUE,
		node TEXT,
		state TEXT NOT NULL DEFAULT 'waiting',
		result TEXT,
		PRIMARY KEY (run_id, position)
	) STRICT;
	`,
	`
	ALTER TABLE service_settings ADD COLUMN no_backup INTEGER NOT NULL DEFAULT 0;
	-- Tasks whose outcome is known. A finished task never changes, so its log is read once.
	CREATE TABLE backup_tasks (
		upid TEXT PRIMARY KEY,
		node TEXT NOT NULL,
		type TEXT NOT NULL,
		-- Covers several guests, or none that is named
		bulk INTEGER NOT NULL,
		at INTEGER NOT NULL,
		-- Set if the task failed before it reached any guest
		error TEXT
	) STRICT;
	CREATE TABLE backup_results (
		upid TEXT NOT NULL REFERENCES backup_tasks(upid) ON DELETE CASCADE,
		vmid INTEGER NOT NULL,
		kind TEXT NOT NULL,
		at INTEGER NOT NULL,
		ok INTEGER NOT NULL,
		error TEXT,
		PRIMARY KEY (upid, vmid)
	) STRICT;
	CREATE INDEX backup_results_of_guest ON backup_results (vmid, kind, at);
	`,
	`
	CREATE TABLE schedules (
		id TEXT PRIMARY KEY,
		enabled INTEGER NOT NULL DEFAULT 1,
		-- ScheduleSpec as JSON
		spec TEXT NOT NULL,
		next_at INTEGER,
		-- ScheduleResult as JSON
		last TEXT,
		-- A missed run is reported until the user has seen it
		seen INTEGER NOT NULL DEFAULT 1
	) STRICT;
	ALTER TABLE bulk_runs ADD COLUMN schedule_id TEXT;
	`,
	`
	-- What the run updates: app or os
	ALTER TABLE bulk_runs ADD COLUMN kind TEXT NOT NULL DEFAULT 'app';
	`,
	`
	-- What messages have been sent about, or will be
	CREATE TABLE notify_state (
		key TEXT PRIMARY KEY,
		kind TEXT NOT NULL,
		tone TEXT NOT NULL,
		title TEXT NOT NULL,
		text TEXT NOT NULL,
		path TEXT NOT NULL,
		first_seen INTEGER NOT NULL,
		gone_since INTEGER,
		sent INTEGER NOT NULL DEFAULT 0,
		-- Happened once, so it is forgotten as soon as it is sent
		event INTEGER NOT NULL DEFAULT 0
	) STRICT;
	`,
	`
	ALTER TABLE bulk_runs ADD COLUMN auto_rollback INTEGER NOT NULL DEFAULT 0;
	-- The version a scheduled update is supposed to bring
	ALTER TABLE bulk_items ADD COLUMN target TEXT;
	-- Versions that had to be undone. Schedules leave them out.
	CREATE TABLE skipped_versions (
		vmid INTEGER PRIMARY KEY,
		version TEXT NOT NULL
	) STRICT;
	`,
	`
	-- Every run of a schedule that is over. Before this, only the last one was kept.
	CREATE TABLE schedule_runs (
		id INTEGER PRIMARY KEY,
		schedule_id TEXT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
		at INTEGER NOT NULL,
		outcome TEXT NOT NULL,
		text TEXT NOT NULL,
		-- ScheduleRunItem[] as JSON
		items TEXT NOT NULL DEFAULT '[]'
	) STRICT;
	CREATE INDEX schedule_runs_in_order ON schedule_runs (schedule_id, at);
	INSERT INTO schedule_runs (schedule_id, at, outcome, text)
		SELECT id, last ->> 'at',
			CASE
				WHEN last ->> 'kind' <> 'done' THEN last ->> 'kind'
				WHEN last ->> 'text' LIKE '%fehlgeschlagen%' OR last ->> 'text' LIKE '%unterbrochen%' THEN 'failed'
				WHEN last ->> 'text' LIKE '%zurückgerollt%' OR last ->> 'text' LIKE '%übersprungen%' OR last ->> 'text' LIKE '%selbst machen%' THEN 'partly'
				ELSE 'ok'
			END,
			last ->> 'text'
		FROM schedules WHERE last ->> 'kind' IN ('done', 'nothing', 'missed');
	`,
	`
	-- Empty for sessions from before this version, until their device comes back
	ALTER TABLE sessions ADD COLUMN created_at INTEGER;
	ALTER TABLE sessions ADD COLUMN seen_at INTEGER;
	ALTER TABLE sessions ADD COLUMN address TEXT;
	ALTER TABLE sessions ADD COLUMN user_agent TEXT;
	CREATE TABLE second_factors (
		user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
		-- Base32. The app has to calculate with it, so a hash is not possible.
		secret TEXT NOT NULL,
		created_at INTEGER NOT NULL,
		-- 0 until the first code from the phone was right
		active INTEGER NOT NULL DEFAULT 0,
		-- Each code works only once
		last_step INTEGER NOT NULL DEFAULT 0
	) STRICT;
	CREATE TABLE recovery_codes (
		user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		code_hash TEXT NOT NULL,
		PRIMARY KEY (user_id, code_hash)
	) STRICT;
	-- The password was right, the code is still missing
	CREATE TABLE pending_logins (
		token_hash TEXT PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
		expires_at INTEGER NOT NULL
	) STRICT;
	`,
	`
	-- When someone really used the app there. seen_at also counts pages that refresh themselves.
	ALTER TABLE sessions ADD COLUMN used_at INTEGER;
	UPDATE sessions SET used_at = COALESCE(seen_at, unixepoch() * 1000);
	`,
	`
	-- iPhones with the app that want messages
	CREATE TABLE phones (
		id INTEGER PRIMARY KEY,
		-- Where Apple delivers to
		token TEXT NOT NULL UNIQUE,
		app_id TEXT NOT NULL,
		-- 1 for an app straight from Xcode
		sandbox INTEGER NOT NULL DEFAULT 0,
		name TEXT NOT NULL,
		session TEXT NOT NULL,
		added_at INTEGER NOT NULL
	) STRICT;
	-- Whoever is signed out gets nothing anymore. A session that has only run out does not count:
	-- someone who has not opened the app for weeks still wants to know when something breaks.
	CREATE TRIGGER signed_out_phones AFTER DELETE ON sessions WHEN OLD.expires_at > unixepoch() * 1000 BEGIN
		DELETE FROM phones WHERE session = OLD.token_hash;
	END;
	`,
	`
	-- Only the phone can read what is encrypted with it. NULL for an app that does not support this.
	ALTER TABLE phones ADD COLUMN message_key TEXT;
	`
];

/** `target` is only for tests, which look at what an update does with older data. */
export function openDatabase(path: string, target = migrations.length): DatabaseSync {
	if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
	const db = new DatabaseSync(path);
	if (path !== ':memory:') chmodSync(path, 0o600);
	db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
	const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
	for (let version = row.user_version; version < target; version++) {
		db.exec(`BEGIN; ${migrations[version]} PRAGMA user_version = ${version + 1}; COMMIT;`);
	}
	return db;
}

let current: DatabaseSync | undefined;

export function getDb(): DatabaseSync {
	current ??= openDatabase(getConfig().databasePath);
	return current;
}
