import type { DatabaseSync } from 'node:sqlite';
import { verifyPassword } from './auth/password.ts';
import { removeSecondFactor } from './auth/second-factor.ts';
import { setPassword } from './auth/users.ts';
import { addDemoRuns } from './services/schedules-demo.ts';
import { createSchedules } from './services/schedules.ts';
import { getAllServiceSettings, saveServiceSettings } from './db/settings.ts';

export const DEMO_USER = 'demo';
export const DEMO_PASSWORD = 'demo';

const links: [vmid: number, link: string, favorite: boolean][] = [
	[101, 'http://192.168.1.101/', false],
	[102, 'http://192.168.1.102:81/', false],
	[103, 'https://192.168.1.103:8000/', true],
	[104, 'http://192.168.1.104:8096/', true],
	[105, 'http://192.168.1.105:3000/', false],
	[201, 'http://192.168.1.201:8000/', true],
	[202, 'http://192.168.1.202:2283/', true],
	[203, 'http://192.168.1.203:9000/', false],
	[205, 'http://192.168.1.205:3001/', false],
	[301, 'http://192.168.1.51/', false],
	[302, 'http://192.168.1.52:3000/', false]
];

const never = () => Promise.reject(new Error('Nur zum Speichern'));

function saveDemoSchedule(db: DatabaseSync) {
	createSchedules({ db, launch: never }).save(null, {
		kind: 'app', repeat: 'weekly', weekday: 7, monthday: 1, time: '04:00', zone: 'Europe/Berlin', vmids: null, backup: 'snapshot', onError: 'continue', autoRollback: true
	});
}

/** Only if there are none, so that runs started in the demo stay. */
function setupDemoRuns(db: DatabaseSync) {
	const schedules = createSchedules({ db, launch: never });
	if (db.prepare('SELECT 1 FROM schedule_runs').get() === undefined) addDemoRuns(schedules);
}

/** The login page names the password. So it is valid again after a restart, whatever was tried out in the demo. */
async function setupDemoUser(db: DatabaseSync) {
	const user = db.prepare('SELECT id, password_hash FROM users WHERE name = ?').get(DEMO_USER) as { id: number; password_hash: string } | undefined;
	if (user) removeSecondFactor(db, user.id);
	if (!user || !(await verifyPassword(DEMO_PASSWORD, user.password_hash))) await setPassword(db, DEMO_USER, DEMO_PASSWORD);
}

export async function setupDemo(db: DatabaseSync): Promise<void> {
	await setupDemoUser(db);
	const known = getAllServiceSettings(db);
	const withoutBackup = [204, 305];
	for (const vmid of withoutBackup) {
		if (known.has(vmid)) continue;
		saveServiceSettings(db, vmid, {
			displayName: null, icon: null, link: null, favorite: false, mayBeOff: false, checkUrl: null, noBackup: true
		});
	}
	if (known.size === 0) {
		saveDemoSchedule(db);
		for (const [vmid, link, favorite] of links) {
			saveServiceSettings(db, vmid, {
				displayName: null,
				icon: null,
				link,
				favorite,
				mayBeOff: false,
				checkUrl: null,
				noBackup: false
			});
		}
	}
	setupDemoRuns(db);
}
