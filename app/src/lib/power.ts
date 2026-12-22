import type { GuestStatus, PowerAction } from './types.ts';

export const powerText: Record<PowerAction, { label: string; busy: string; done: string }> = {
	start: { label: 'Starten', busy: 'Startet', done: 'läuft' },
	reboot: { label: 'Neu starten', busy: 'Startet neu', done: 'ist neu gestartet' },
	shutdown: { label: 'Herunterfahren', busy: 'Fährt herunter', done: 'ist heruntergefahren' },
	stop: { label: 'Hart stoppen', busy: 'Wird gestoppt', done: 'ist gestoppt' }
};

export const isPowerAction = (value: unknown): value is PowerAction =>
	typeof value === 'string' && Object.hasOwn(powerText, value);

export function availableActions(guest: {
	status: GuestStatus;
	isOwn: boolean;
	nodeOnline: boolean;
	busy: PowerAction | null;
}): PowerAction[] {
	if (guest.isOwn || !guest.nodeOnline || guest.status === 'unknown') return [];
	// A guest that hangs while shutting down can still be stopped the hard way.
	if (guest.busy) return guest.busy === 'shutdown' ? ['stop'] : [];
	return guest.status === 'running' ? ['reboot', 'shutdown', 'stop'] : ['start'];
}
