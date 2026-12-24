import { resolve } from '$app/paths';

/** Sends a wish about the version of the app. Returns the problem, or null. */
export async function sendSelfUpdate(action: 'check' | 'later' | 'start', csrf: string): Promise<string | null> {
	const body = new FormData();
	body.set('action', action);
	body.set('csrf', csrf);
	try {
		const response = await fetch(resolve('/(app)/version'), { method: 'POST', body });
		// The session has ended and the server sent us to the login page.
		if (response.redirected) location.reload();
		if (response.ok) return null;
		const isJson = response.headers.get('content-type')?.includes('json');
		return isJson ? ((await response.json()) as { message: string }).message : 'Das hat nicht geklappt. Lade die Seite neu und versuche es noch einmal.';
	} catch {
		return 'Die App ist gerade nicht erreichbar. Prüfe deine Verbindung.';
	}
}
