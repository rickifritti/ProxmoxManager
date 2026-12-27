import { resolve } from '$app/paths';

/** The server does not need to know it more exactly. */
const PAUSE = 5 * 60_000;

/**
 * Tells the server that someone is there: on a click, a key, scrolling, or when the page
 * comes back to the front. Without this, a session ends after some days. The regular
 * refresh of the pages does not count. Returns how to stop.
 */
export function watchUse(csrf: () => string): () => void {
	// The page has just been opened, which the server has noticed itself.
	let told = Date.now();
	const tell = () => {
		if (document.hidden || Date.now() - told < PAUSE) return;
		told = Date.now();
		const body = new FormData();
		body.set('csrf', csrf());
		// Next time is early enough if it does not arrive.
		fetch(resolve('/(app)/benutzt'), { method: 'POST', body }).catch(() => (told = 0));
	};
	const events = ['pointerdown', 'keydown', 'wheel', 'visibilitychange'];
	for (const name of events) document.addEventListener(name, tell, { passive: true });
	return () => {
		for (const name of events) document.removeEventListener(name, tell);
	};
}
