import type { GuestStatus, PowerAction } from './types.ts';

const actions: PowerAction[] = ['start', 'reboot', 'shutdown', 'stop'];

export const isPowerAction = (value: unknown): value is PowerAction => actions.some((action) => action === value);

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
