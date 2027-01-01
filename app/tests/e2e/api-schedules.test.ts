import { expect, test } from '@playwright/test';

const API = '/api/v1/schedules';
const weekly = { kind: 'app', repeat: 'weekly', weekday: 3, monthday: 1, time: '03:30', zone: 'Europe/Berlin', vmids: null, backup: 'service', onError: 'continue', autoRollback: true };

test('Die App legt Zeitpläne an, ändert, pausiert und löscht sie', async ({ request }) => {
	const { token } = await (await request.post('/api/v1/login', { data: { name: 'demo', password: 'demo' } })).json();
	const headers = { authorization: `Bearer ${token}`, 'accept-language': 'de' };
	const view = async () => (await request.get(API, { headers })).json();
	const post = (path: string, data: object = {}) => request.post(`${API}${path}`, { headers, data });

	const before = await view();
	expect(before).toMatchObject({ problem: null, missed: false });
	expect(before.schedules[0].runs.length).toBeGreaterThan(3);
	// The newest first
	expect(before.schedules[0].runs[0].at).toBeGreaterThan(before.schedules[0].runs[1].at);
	const known = new Set(before.schedules.map(({ id }: { id: string }) => id));
	const added = async () => (await view()).schedules.find(({ id }: { id: string }) => !known.has(id));

	expect((await post('', weekly)).status()).toBe(200);
	const created = await added();
	expect(created).toMatchObject({ ...weekly, enabled: true, last: null, waiting: null, runs: [] });
	expect(new Date(created.nextAt * 1000).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', hour: '2-digit', minute: '2-digit' })).toBe('Mittwoch, 03:30');

	const vmid = before.services.find((service: { app: string | null }) => service.app === 'available').vmid;
	expect((await post(`/${created.id}`, { ...weekly, repeat: 'monthly', monthday: 15, vmids: [vmid], backup: 'none' })).status()).toBe(200);
	// Without a snapshot there is no way back.
	expect(await added()).toMatchObject({ id: created.id, repeat: 'monthly', monthday: 15, vmids: [vmid], backup: 'none', autoRollback: false });

	expect((await post(`/${created.id}/enabled`, { enabled: false })).status()).toBe(200);
	expect(await added()).toMatchObject({ enabled: false, nextAt: null });
	expect((await post(`/${created.id}/enabled`, { enabled: true })).status()).toBe(200);
	expect((await added()).nextAt).toBeGreaterThan(Date.now() / 1000);

	expect((await post(`/${created.id}/run`)).status()).toBe(200);
	const second = await post(`/${created.id}/run`);
	expect(second.status()).toBe(409);
	expect((await second.json()).message).toContain('Es liefen bereits andere Updates.');
	expect((await post('/seen')).status()).toBe(200);

	expect((await request.delete(`${API}/${created.id}`, { headers, data: {} })).status()).toBe(200);
	expect(await added()).toBeUndefined();
	expect((await post(`/${created.id}`, weekly)).status()).toBe(409);
	expect((await post(`/${created.id}/run`)).status()).toBe(409);
});

test('Unvollständige Zeitpläne werden mit einem Grund abgelehnt', async ({ request }) => {
	const { token } = await (await request.post('/api/v1/login', { data: { name: 'demo', password: 'demo' } })).json();
	const headers = { authorization: `Bearer ${token}`, 'accept-language': 'de' };
	const count = async () => (await (await request.get(API, { headers })).json()).schedules.length;
	const before = await count();
	for (const [data, message] of [
		[{ ...weekly, vmids: [] }, 'Wähle mindestens einen Container.'],
		[{ ...weekly, vmids: ['quatsch'] }, 'Wähle mindestens einen Container.'],
		[{ ...weekly, time: '25:00' }, 'Gib eine Uhrzeit an, zum Beispiel 04:00.'],
		[{ ...weekly, zone: 'Mond/Krater' }, 'Die Zeitzone ist unbekannt.'],
		[{ ...weekly, vmids: undefined }, null],
		[{}, null]
	] as const) {
		const answer = await request.post(API, { headers, data });
		expect(answer.status()).toBe(400);
		if (message) expect(await answer.json()).toEqual({ message });
	}
	const unknown = await request.post(API, { headers, data: { ...weekly, vmids: [999] } });
	expect(unknown.status()).toBe(409);
	expect(await count()).toBe(before);
});
