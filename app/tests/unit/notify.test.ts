import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { show, unpack } from '../../src/lib/i18n/kept.ts';
import { withLanguage } from '../../src/lib/server/language.ts';
import { openDatabase } from '../../src/lib/server/db/index.ts';
import { setSetting } from '../../src/lib/server/db/settings.ts';
import { parseNotify } from '../../src/lib/server/services/input.ts';
import {
	changeNotifySettings, compose, createNotifier, DELAY, getNotifySettings, isQuiet, lookAtHome, lookAtProblem, newTopic,
	NotifyError, scheduleNews, sendToNtfy, switchOn, type Finding, type Look, type LookInput, type Message, type Notifier
} from '../../src/lib/server/services/notify.ts';
import type { BulkRun, HostUpdate, SecurityInfo, SelfUpdateView } from '../../src/lib/types.ts';

const down = (vmid = 201, extra: Partial<Finding> = {}): Finding => ({
	key: `service-${vmid}-down`, kind: 'down', tone: 'bad', title: `Dienst ${vmid} läuft nicht`, text: 'Er ist aus.', path: `/dienst/${vmid}`, ...extra
});
const backup: Finding = { key: 'backup-202', kind: 'backup', tone: 'warn', title: 'Immich: Backup zu alt', text: 'Alt.', path: '/dienst/202' };
const look = (findings: Finding[], absent: ReturnType<Look['absent']> = 'fixed'): Look => ({ findings, absent: () => absent });

it('zeigt den Grund eines Fehlers später in der Sprache dessen, der hinsieht', async () => {
	const db = openDatabase(':memory:');
	const notifier = createNotifier({ db, send: (settings, message) => sendToNtfy(settings, message, () => Promise.resolve(new Response(null, { status: 418 }))) });
	expect(await notifier.test()).not.toBeNull();
	const [entry] = notifier.log();
	expect(entry!.title).toBe('Testnachricht');
	expect(show(unpack(entry!.error!))).toBe('Der ntfy-Server hat die Nachricht abgelehnt (Fehler 418).');
	expect(withLanguage('en', () => show(unpack(entry!.error!)))).toBe('The ntfy server rejected the message (error 418).');
});

describe('Sprache der Nachrichten', () => {
	it('kommt beim ersten Einschalten von dem, der einschaltet, und bleibt danach', () => {
		const db = openDatabase(':memory:');
		expect(withLanguage('en', () => switchOn(db))).toMatchObject({ enabled: true, language: 'en' });
		changeNotifySettings(db, { enabled: false });
		expect(withLanguage('de', () => switchOn(db)).language).toBe('en');
	});
	it('bleibt Deutsch, wenn es sie vor v1.1.0 schon gab oder der Wert unbekannt ist', () => {
		const db = openDatabase(':memory:');
		setSetting(db, 'notify', JSON.stringify({ enabled: false, topic: 'pm-alt' }));
		expect(withLanguage('en', () => switchOn(db))).toMatchObject({ topic: 'pm-alt', language: 'de' });
		setSetting(db, 'notify', JSON.stringify({ enabled: true, language: 'constructor' }));
		expect(getNotifySettings(db).language).toBe('de');
	});
	it('gilt für die ganze Nachricht', () => {
		const message = withLanguage('en', () => compose(lookAtHome({ items: [], services: [], overview: { nodes: [], poolErrors: [], quorate: true }, backups: {}, unreadableHosts: [] }, null, { version: '0.7.0', newer: [{ version: '0.8.0', notes: '', helper: true }], later: false } as unknown as SelfUpdateView).findings, false));
		expect(message).toMatchObject({ title: 'Undryx Server 0.8.0 is available', text: 'Version 0.7.0 is installed. The Update Agents then need an update too.' });
	});
});

describe('Melden', () => {
	let db: DatabaseSync;
	let clock: number;
	let sent: Message[];
	let broken: boolean;
	let notifier: Notifier;
	const create = () =>
		createNotifier({
			db,
			now: () => clock,
			send: (_, message) => {
				if (broken) return Promise.reject(new NotifyError('Weg.'));
				sent.push(message);
				return Promise.resolve();
			}
		});
	const at = async (seconds: number, value: Look) => {
		clock += seconds;
		await notifier.check(value);
	};
	beforeEach(() => {
		db = openDatabase(':memory:');
		clock = 1_800_000_000;
		sent = [];
		broken = false;
		notifier = create();
		changeNotifySettings(db, { enabled: true, tested: true });
	});

	it('schickt nichts, solange es aus oder nicht getestet ist', async () => {
		changeNotifySettings(db, { tested: false });
		await at(0, look([backup]));
		expect(sent).toHaveLength(0);
		expect(await notifier.test()).toBeNull();
		await at(0, look([backup]));
		expect(sent.map((m) => m.title)).toEqual(['Testnachricht', 'Immich: Backup zu alt']);
		changeNotifySettings(db, { enabled: false });
		await at(DELAY, look([down()]));
		await at(DELAY, look([down()]));
		expect(sent).toHaveLength(2);
	});
	it('meldet einen Ausfall erst nach 3 Minuten und nur einmal, auch nach einem Neustart der App', async () => {
		await at(0, look([down()]));
		await at(DELAY - 1, look([down()]));
		expect(sent).toHaveLength(0);
		await at(1, look([down()]));
		notifier = create();
		await at(3600, look([down()]));
		expect(sent).toHaveLength(1);
	});
	it('schweigt bei einem kurzen Neustart und solange der Zustand unklar ist', async () => {
		await at(0, look([down()]));
		await at(60, look([]));
		await at(DELAY, look([down()]));
		await at(DELAY, look([], 'unsure'));
		expect(sent).toHaveLength(0);
	});
	it('fasst zusammen, was gleichzeitig fällig ist', async () => {
		await at(0, look([backup, { ...backup, key: 'backup-203', tone: 'bad', title: 'Mealie: Backup fehlgeschlagen', path: '/dienst/203' }]));
		expect(sent).toMatchObject([{ title: '2 Dienste mit Problemen', text: '• Mealie: Backup fehlgeschlagen\n• Immich: Backup zu alt', priority: 4, path: '/' }]);
	});
	it('meldet sich noch einmal, wenn es schlimmer wird', async () => {
		await at(0, look([backup]));
		await at(60, look([{ ...backup, tone: 'bad' }]));
		await at(60, look([{ ...backup, tone: 'bad' }]));
		await at(60, look([backup]));
		expect(sent).toHaveLength(2);
	});
	it('meldet „behoben“ nur auf Wunsch und nur, wenn es sicher ist', async () => {
		changeNotifySettings(db, { recovered: true });
		await at(0, look([backup]));
		await at(DELAY * 9, look([], 'unsure'));
		await at(60, look([]));
		expect(sent).toHaveLength(1);
		await at(DELAY, look([]));
		expect(sent[1]).toMatchObject({ title: 'Behoben: Immich: Backup zu alt', tag: 'white_check_mark' });
		await at(0, look([backup]));
		await at(0, look([], 'gone'));
		await at(DELAY, look([], 'gone'));
		expect(sent).toHaveLength(3);
	});
	it('meldet einen Speicher am Grenzwert nicht ständig neu', async () => {
		const pool: Finding = { ...backup, key: 'pool-pve-2-data', kind: 'storage' };
		for (let i = 0; i < 10; i++) {
			await at(300, look([pool]));
			await at(300, look([]));
		}
		expect(sent).toHaveLength(1);
	});
	it('wartet die Ruhezeit ab und schickt danach nur, was noch offen ist', async () => {
		clock = Date.parse('2026-12-23T22:00:00Z') / 1000;
		changeNotifySettings(db, { quiet: { from: '22:00', to: '07:00' }, zone: 'Europe/Berlin' });
		await at(0, look([backup, down()]));
		await at(3600, look([backup]));
		expect(sent).toHaveLength(0);
		await at(8 * 3600, look([backup]));
		expect(sent.map((m) => m.title)).toEqual(['Immich: Backup zu alt']);
	});
	it('versucht es weiter, wenn ntfy nicht erreichbar ist, aber nicht pausenlos', async () => {
		broken = true;
		await at(0, look([backup]));
		await at(30, look([backup]));
		await at(30, look([backup]));
		expect(notifier.log()).toMatchObject([{ error: 'Weg.' }]);
		broken = false;
		await at(60, look([backup]));
		expect(sent).toHaveLength(0);
		await at(60, look([backup]));
		await at(600, look([backup]));
		expect(sent).toHaveLength(1);
		expect(notifier.log()).toMatchObject([{ error: null }, { error: 'Weg.' }]);
	});
	it('beachtet die Auswahl', async () => {
		await at(0, look([{ ...backup, kind: 'newUpdates' }, { ...backup, key: 'job-1', kind: 'update', covered: true }]));
		notifier.event({ kind: 'scheduleOk', tone: 'info', title: 'Fertig', text: '', path: '/' });
		await at(60, look([]));
		expect(sent).toHaveLength(0);
		changeNotifySettings(db, { kinds: ['scheduleOk'] });
		notifier.event({ kind: 'scheduleOk', tone: 'info', title: 'Fertig', text: '', path: '/' });
		await at(60, look([]));
		await at(60, look([]));
		expect(sent.map((m) => m.title)).toEqual(['Fertig']);
	});
});

describe('Nachricht', () => {
	it('verrät ohne Namen nichts und nie eine IP', () => {
		expect(compose([down()], true)).toMatchObject({ title: 'Undryx Server', text: 'Ein Dienst mit Problemen.' });
		expect(compose([down(1, { title: 'nas 192.168.1.20 läuft nicht' })], false).title).toBe('nas … läuft nicht');
		expect(compose(Array.from({ length: 12 }, (_, i) => down(i)), false).text).toMatch(/und 2 weitere$/);
	});
	it('erkennt die Ruhezeit auch über Mitternacht', () => {
		const night = { quiet: { from: '22:00', to: '07:00' }, zone: 'Europe/Berlin' };
		const time = (iso: string) => Date.parse(iso) / 1000;
		expect(isQuiet(night, time('2026-12-23T20:59:00Z'))).toBe(false);
		expect(isQuiet(night, time('2026-12-23T21:00:00Z'))).toBe(true);
		expect(isQuiet(night, time('2026-12-23T05:59:00Z'))).toBe(true);
		expect(isQuiet(night, time('2026-12-23T06:00:00Z'))).toBe(false);
		expect(isQuiet({ ...night, quiet: null }, 0)).toBe(false);
	});
	it('geht so an ntfy, wie ntfy es erwartet', async () => {
		const seen: unknown[] = [];
		let status = 200;
		const server = createServer((request, response) => {
			let body = '';
			request.on('data', (part) => (body += part));
			request.on('end', () => {
				seen.push([request.method, request.url, JSON.parse(body)]);
				response.writeHead(status).end('{}');
			});
		});
		await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
		const to = { server: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, topic: 'pm-x', link: null };
		const message: Message = { title: 'Jellyfin läuft nicht', text: 'Aus.', priority: 4, tag: 'warning', path: '/dienst/104' };
		try {
			await sendToNtfy(to, message);
			expect(seen[0]).toEqual(['POST', '/', { topic: 'pm-x', title: 'Jellyfin läuft nicht', message: 'Aus.', priority: 4, tags: ['warning'] }]);
			await sendToNtfy({ ...to, link: 'https://pm.home' }, message);
			expect(seen[1]).toMatchObject(['POST', '/', { click: 'https://pm.home/dienst/104' }]);
			status = 429;
			await expect(sendToNtfy(to, message)).rejects.toThrow(/zu viele/);
			status = 403;
			await expect(sendToNtfy(to, message)).rejects.toThrow(/Anmeldung/);
		} finally {
			server.close();
		}
		await expect(sendToNtfy(to, message, vi.fn(() => Promise.reject(new Error('x'))))).rejects.toThrow(/nicht erreichbar/);
	});
	it('nutzt ein langes zufälliges Thema und behält es', () => {
		expect(newTopic()).toMatch(/^pm-[a-z2-9]{24}$/);
		expect(newTopic()).not.toBe(newTopic());
		const db = openDatabase(':memory:');
		const { topic } = changeNotifySettings(db, { enabled: true });
		changeNotifySettings(db, { enabled: false });
		expect(getNotifySettings(db).topic).toBe(topic);
	});
});

describe('Was die Startseite weiß', () => {
	const service = (extra: object) => ({ vmid: 201, title: 'Paperless', node: 'pve-2', status: 'running', busy: null, updating: null, update: null, os: null, ...extra });
	const home = (extra: { services?: object[]; items?: object[]; online?: boolean; backups?: object; poolErrors?: object[] } = {}) =>
		({
			items: extra.items ?? [],
			services: extra.services ?? [service({})],
			overview: { nodes: [{ name: 'pve-2', online: extra.online ?? true }], poolErrors: extra.poolErrors ?? [], quorate: true },
			backups: extra.backups ?? {},
			unreadableHosts: []
		}) as unknown as LookInput;
	const absent = (key: string, extra: Parameters<typeof home>[0]) => lookAtHome(home(extra), null).absent(key);

	it('nennt einen Dienst nur dann behoben, wenn er läuft', () => {
		const key = 'service-201-down';
		expect(absent(key, {})).toBe('fixed');
		expect(absent(key, { online: false })).toBe('unsure');
		expect(absent(key, { services: [service({ busy: 'start' })] })).toBe('unsure');
		expect(absent(key, { services: [service({ status: 'unknown' })] })).toBe('unsure');
		expect(absent(key, { services: [service({ status: 'stopped' })] })).toBe('gone');
		expect(absent(key, { services: [] })).toBe('gone');
	});
	it('hält Backups, Speicher und Updates offen, solange sie nicht lesbar sind', () => {
		expect(absent('backup-201', {})).toBe('unsure');
		expect(absent('backup-201', { backups: { 201: { tone: 'good' } } })).toBe('fixed');
		// Another guest has been created with the same VMID.
		expect(absent('backup-201', { backups: { 201: { tone: 'unknown', newUntil: 1 } } })).toBe('gone');
		expect(absent('pool-pve-2-pve-data', { poolErrors: [{ node: 'pve-2' }] })).toBe('unsure');
		expect(absent('pool-pve-2-pve-data', {})).toBe('fixed');
		expect(absent('new-app-201-2.0', { services: [service({ update: { state: 'unknown' } })] })).toBe('unsure');
		expect(absent('new-app-201-2.0', { services: [service({ update: { state: 'current' } })] })).toBe('gone');
		expect(absent('node-pve-2', { online: false })).toBe('unsure');
		expect(lookAtProblem({ title: 'Weg', hint: '', detail: '' }).absent('node-pve-2')).toBe('unsure');
	});
	it('meldet eine neue Version der App einmal, außer der Nutzer hat „Später“ gesagt', () => {
		const own = (change: object = {}) =>
			({ version: '0.7.0', newer: [{ version: '0.8.0', notes: '', helper: false }, { version: '0.7.1', notes: '', helper: true }], later: false, ...change }) as SelfUpdateView;
		const found = (self: SelfUpdateView | null) => lookAtHome(home(), null, self).findings;
		expect(found(own())).toEqual([
			{ key: 'new-self-0.8.0', kind: 'newVersion', tone: 'info', title: 'Undryx Server 0.8.0 ist verfügbar', text: 'Installiert ist 0.7.0. Danach müssen auch die Update Agents aktualisiert werden.', path: '/' }
		]);
		for (const nothing of [null, own({ later: true }), own({ newer: [] })]) expect(found(nothing)).toEqual([]);
		expect(absent('new-self-0.8.0', {})).toBe('gone');
		const update: Finding = { ...backup, kind: 'newUpdates', tone: 'info' };
		expect(compose(found(own()), false)).toMatchObject({ tag: 'arrow_up', priority: 2, path: '/' });
		expect(compose([...found(own()), update], true)).toMatchObject({ text: '2 Updates verfügbar.', path: '/' });
	});
	it('meldet OS-Updates auch für den eigenen Container', () => {
		const services = [service({ vmid: 100, title: 'Undryx Server', isOwn: true })];
		const look = (ownSystem: LookInput['ownSystem']) => lookAtHome({ ...home({ services }), ownSystem }, null);
		expect(look({ state: 'available', name: 'Debian 13', packages: 6, security: 2, other: [] }).findings).toMatchObject([{ key: 'new-os-100', title: 'Undryx Server: OS-Update verfügbar', text: '6 Pakete warten.', path: '/dienst/100' }]);
		expect(look({ state: 'checking' }).absent('new-os-100')).toBe('unsure');
		expect(look({ state: 'current', name: 'Debian 13', checkedAt: 1 }).absent('new-os-100')).toBe('gone');
		expect(look(null).findings).toEqual([]);
	});
	describe('Ausgenutzte Lücken', () => {
		const CVE = 'CVE-2025-32463';
		const hole = (id: string, exploited: boolean) => ({ id, score: 8.8, exploited, url: '' });
		const ready = (holes: object[] | null, extra: object = {}, change: object = {}) =>
			({ state: 'ready', changes: [{ title: 'sudo', packages: ['sudo'], kernel: false, holes, ...change }], missing: 0, exploitedKnown: true, offline: false, ...extra }) as unknown as SecurityInfo;
		const waits = { state: 'available', installed: '1.0', latest: '1.1', name: 'Debian 13', packages: 1 };
		const look = (security: Partial<NonNullable<LookInput['security']>> | null, changed: object = {}, online = true) =>
			lookAtHome({ ...home({ services: [service({ os: waits, update: waits, ...changed })], online }), security: security && { os: {}, apps: {}, own: null, hosts: [], ...security } }, null);
		const found = (value: Look) => value.findings.filter(({ kind }) => kind === 'exploited');
		const host = (security: SecurityInfo | null, state = 'available') => ({ name: 'pve-2', os: { ...waits, state }, restart: false, security }) as unknown as HostUpdate;

		it('nennt Dienst, Lücke und was dagegen hilft', () => {
			const info = ready([hole(CVE, true), hole('CVE-2025-32462', false)]);
			expect(found(look({ os: { 201: info } }))).toEqual([{
				key: `exploited-os-201-${CVE}`, kind: 'exploited', tone: 'bad', path: '/dienst/201',
				title: `Paperless: ${CVE} wird schon ausgenutzt`,
				text: 'Die Lücke steckt in sudo. Das wartende OS-Update schließt sie. Bitte bald aktualisieren.'
			}]);
			expect(found(look({ apps: { 201: info } }))).toMatchObject([{ key: `exploited-app-201-${CVE}`, text: 'Das wartende Update der App schließt die Lücke. Bitte bald aktualisieren.' }]);
			expect(found(look({ hosts: [host(info)] }))).toMatchObject([{ key: `exploited-node-pve-2-${CVE}`, title: `pve-2: ${CVE} wird schon ausgenutzt`, path: '/updates?art=os' }]);
			expect(found(look({ own: info }, { isOwn: true }))).toMatchObject([{ key: `exploited-os-201-${CVE}` }]);
		});
		it('schweigt ohne Auftrag, ohne Daten und bei Lücken im Kernel', () => {
			expect(found(look(null))).toEqual([]);
			for (const info of [{ state: 'checking' }, { state: 'failed' }, { state: 'outdated' }, ready(null), ready([hole(CVE, false)]), ready([hole(CVE, true)], {}, { kernel: true })] as SecurityInfo[]) {
				expect(found(look({ os: { 201: info } }))).toEqual([]);
			}
		});
		it('nennt eine Lücke nur behoben, wenn das sicher ist', () => {
			const key = `exploited-os-201-${CVE}`;
			const absentWith = (info: SecurityInfo) => look({ os: { 201: info } }).absent(key);
			expect(absentWith(ready([]))).toBe('fixed');
			expect(look({}, { os: { state: 'current' } }).absent(key)).toBe('fixed');
			for (const info of [{ state: 'checking' } as SecurityInfo, ready([], { offline: true }), ready([], { exploitedKnown: false }), ready([], { missing: 2 })]) expect(absentWith(info)).toBe('unsure');
			for (const state of ['checking', 'unknown']) expect(look({}, { os: { state } }).absent(key)).toBe('unsure');
			expect(look({}, { os: null }).absent(key)).toBe('unsure');
			expect(look({}, { os: { state: 'current' } }, false).absent(key)).toBe('unsure');
			expect(look({}).absent(`exploited-os-999-${CVE}`)).toBe('gone');
			expect(look(null).absent(key)).toBe('gone');
			expect(look({}, { update: { state: 'current' } }).absent(`exploited-app-201-${CVE}`)).toBe('fixed');
			expect(look({ hosts: [host(null, 'current')] }).absent(`exploited-node-pve-2-${CVE}`)).toBe('fixed');
			expect(look({}).absent(`exploited-node-pve-9-${CVE}`)).toBe('gone');
		});
		it('klingelt einmal und dann erst wieder bei einer neuen Lücke', async () => {
			const db = openDatabase(':memory:');
			changeNotifySettings(db, { enabled: true, tested: true, kinds: ['exploited'] });
			const sent: Message[] = [];
			const notifier = createNotifier({ db, send: (_, message) => Promise.resolve(void sent.push(message)) });
			const first = look({ os: { 201: ready([hole(CVE, true)]) } });
			await notifier.check(first);
			await notifier.check(first);
			await notifier.check(look({ os: { 201: { state: 'checking' } } }));
			await notifier.check(first);
			expect(sent).toMatchObject([{ title: `Paperless: ${CVE} wird schon ausgenutzt`, priority: 4 }]);
			await notifier.check(look({ os: { 201: ready([hole(CVE, true), hole('CVE-2026-1111', true)]) } }));
			expect(sent).toHaveLength(2);
			expect(sent[1]!.title).toBe('Paperless: CVE-2026-1111 wird schon ausgenutzt');
			expect(compose(found(first), true).text).not.toMatch(/Paperless|CVE/);
		});
		it('ist am Anfang aus', () => {
			expect(getNotifySettings(openDatabase(':memory:')).kinds).not.toContain('exploited');
		});
	});
	it('zählt jedes Backup einzeln', () => {
		const services = [service({}), service({ vmid: 202, title: 'Immich' })];
		const { findings } = lookAtHome(home({ services, backups: { 201: { tone: 'bad', lastSuccess: 1 }, 202: { tone: 'warn', lastSuccess: null } } }), null);
		expect(findings.map(({ key, title }) => [key, title])).toEqual([
			['backup-201', 'Paperless: Backup fehlgeschlagen'],
			['backup-202', 'Immich: noch kein Backup']
		]);
	});
	it('fasst einen Zeitplan zu einer Nachricht zusammen', () => {
		const run = (...states: string[]) =>
			({ schedule: 's', kind: 'app', cancelled: false, items: states.map((state, i) => ({ vmid: 201 + i, title: `D${i}`, state })) }) as unknown as BulkRun;
		expect(scheduleNews(run('done', 'done'), undefined)).toMatchObject({ kind: 'scheduleOk', tone: 'info' });
		expect(scheduleNews(run('done', 'failed'), undefined)).toMatchObject({ kind: 'update', text: '(Apps): 1 aktualisiert, 1 fehlgeschlagen. Betroffen: D1.' });
		const withHint = run('done', 'done');
		withHint.items[1]!.problem = { title: 'Eine Paketquelle braucht deine Zustimmung', hint: '', detail: '' };
		expect(scheduleNews(withHint, undefined)).toMatchObject({ kind: 'update', text: '(Apps): 2 aktualisiert. Betroffen: D1.' });
		expect(scheduleNews(run('done', 'rolled_back'), undefined)).toMatchObject({ tone: 'warn', title: 'D1: Update fehlgeschlagen, alte Version läuft wieder' });
		expect(scheduleNews(run('failed', 'rolled_back'), undefined)?.text).toContain('Betroffen: D0, D1 (alte Version läuft wieder).');
		expect(scheduleNews({ ...run('done'), cancelled: true }, undefined)).toBeNull();
		const item = { id: 'job-7', tone: 'warn', title: 'x', text: 'y', target: { kind: 'service', vmid: 201 } };
		expect(lookAtHome(home({ items: [item] }), run('failed')).findings[0]).toMatchObject({ covered: true });
		// A service that is down does not wait for the end of the run.
		expect(lookAtHome(home({ items: [{ ...item, tone: 'bad' }] }), run('failed')).findings[0]).toMatchObject({ covered: false });
		expect(lookAtHome(home({ items: [item] }), null).findings[0]).toMatchObject({ covered: false });
	});
});

describe('Einstellungen', () => {
	const parse = (values: Record<string, string>) => {
		const form = new FormData();
		for (const [name, value] of Object.entries({ server: 'https://ntfy.sh', zone: 'Europe/Berlin', language: 'de', ...values })) form.set(name, value);
		return parseNotify(form, 'https://192.168.1.50');
	};
	it('nimmt nur brauchbare Werte und schickt die Adresse nur auf Wunsch mit', () => {
		expect(parse({ kind: 'down' })).toMatchObject({ ok: true, value: { kinds: ['down'], link: null, quiet: null, server: 'https://ntfy.sh' } });
		expect(parse({ link: 'on' })).toMatchObject({ value: { link: 'https://192.168.1.50' } });
		expect(parse({ kind: 'quatsch' })).toMatchObject({ value: { kinds: [] } });
		for (const server of ['', 'ntfy.sh', 'ftp://ntfy.sh', 'https://a:b@ntfy.sh', 'https://ntfy.sh/thema']) expect(parse({ server }).ok).toBe(false);
		for (const host of ['localhost', 'LOCALHOST.', 'ntfy.localhost', '127.0.0.1', '127.1', '2130706433', '0x7f.0.0.1', '0.0.0.0', '169.254.169.254', '[::1]', '[::]', '[::ffff:127.0.0.1]', '[::ffff:a9fe:a9fe]', '[fe80::1]']) {
			expect(parse({ server: `http://${host}:8080` }), host).toMatchObject({ ok: false, message: expect.stringContaining('Container von Undryx Server selbst') });
		}
		for (const host of ['192.168.1.5', '10.0.0.5', '172.16.3.4', '100.64.0.1', '[fd00::5]', 'ntfy.lan', 'localhost.example.org']) expect(parse({ server: `http://${host}` }).ok, host).toBe(true);
		expect(parse({ quiet: 'on', from: '22:00', to: '7' }).ok).toBe(false);
		expect(parse({ quiet: 'on', from: '22:00', to: '22:00' }).ok).toBe(false);
		expect(parse({ language: 'en' })).toMatchObject({ value: { language: 'en' } });
		expect(parse({ language: 'constructor' }).ok).toBe(false);
	});
});
