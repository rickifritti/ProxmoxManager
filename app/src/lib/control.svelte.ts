import { createContext } from 'svelte';
import { refreshAll } from '$app/navigation';
import { resolve } from '$app/paths';
import type { AttentionItem, PowerAction, QuietKind, Service } from './types.ts';

type Target = Pick<Service, 'vmid' | 'title'>;
type Quieted = { kind: QuietKind; services: Target[] };

/** Everything the pages need to act on services. One instance lives in the layout. */
export class Control {
	/** Sent, but not yet confirmed by fresh data. Makes a click visible at once. */
	pending = $state<Record<number, PowerAction | undefined>>({});
	/** The service waiting for the confirmation of a hard stop */
	confirming = $state<Target | null>(null);
	/** The message about several services, while the user picks those it does not matter for */
	choosing = $state<AttentionItem | null>(null);
	/** What is no longer reported since the last click. Can be undone for a moment. */
	quieted = $state<Quieted | null>(null);
	saving = $state(false);
	searching = $state(false);
	/** Whether the window for updating the app itself is open */
	updatingSelf = $state(false);
	/** The app is about to restart, so the pages must not ask it for fresh data. */
	restarting = $state(false);
	error = $state<string | null>(null);
	readonly #csrf: () => string;

	constructor(csrf: () => string) {
		this.#csrf = csrf;
	}

	/** A hard stop only opens the confirmation. Everything else starts right away. */
	run(target: Target, action: PowerAction) {
		if (action === 'stop') this.confirming = { vmid: target.vmid, title: target.title };
		else void this.#start(target.vmid, action);
	}

	confirmStop() {
		const target = this.confirming;
		this.confirming = null;
		if (target) void this.#start(target.vmid, 'stop', true);
	}

	async dismiss(id: string) {
		await this.#post({ dismiss: id });
		await refreshAll();
	}

	/** The user wants it that way, so it is no longer reported. */
	async quiet(kind: QuietKind, services: Target[]) {
		if (await this.#saveQuiet({ kind, services }, true)) this.quieted = { kind, services };
	}

	async undoQuiet() {
		const last = this.quieted;
		this.quieted = null;
		if (last) await this.#saveQuiet(last, false);
	}

	async #saveQuiet({ kind, services }: Quieted, on: boolean): Promise<boolean> {
		if (this.saving) return false;
		this.error = null;
		this.saving = true;
		try {
			const saved = await this.#post({ quiet: kind, vmid: services.map(({ vmid }) => String(vmid)), on: on ? '1' : '0' });
			await refreshAll();
			return saved;
		} finally {
			this.saving = false;
		}
	}

	async #start(vmid: number, action: PowerAction, confirmed = false) {
		this.error = null;
		this.pending[vmid] = action;
		try {
			await this.#post({ vmid: String(vmid), action, ...(confirmed ? { confirmed: '1' } : {}) });
			await refreshAll();
		} finally {
			this.pending[vmid] = undefined;
		}
	}

	async #post(values: Record<string, string | string[]>): Promise<boolean> {
		const body = new FormData();
		for (const [key, value] of Object.entries({ ...values, csrf: this.#csrf() })) for (const entry of [value].flat()) body.append(key, entry);
		try {
			const response = await fetch(resolve('/(app)/aktion'), { method: 'POST', body });
			// The session has ended and the server sent us to the login page.
			if (response.redirected) location.reload();
			else if (!response.ok) {
				const isJson = response.headers.get('content-type')?.includes('json');
				this.error = isJson
					? ((await response.json()) as { message: string }).message
					: 'Das hat nicht geklappt. Lade die Seite neu und versuche es noch einmal.';
			}
			return response.ok && !response.redirected;
		} catch {
			this.error = 'Die App ist gerade nicht erreichbar. Prüfe deine Verbindung.';
			return false;
		}
	}
}

export const [getControl, setControl] = createContext<Control>();
