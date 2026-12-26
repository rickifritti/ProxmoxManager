import type { Texts } from '../index.ts';

export default {
	state: {
		unknown: 'Unknown',
		down: 'Down',
		off: 'Off',
		diskFull: 'Running, disk almost full',
		running: 'Running'
	},
	power: {
		start: { label: 'Start', busy: 'Starting', done: 'is running', of: (title) => `Start ${title}` },
		reboot: { label: 'Restart', busy: 'Restarting', done: 'has restarted', of: (title) => `Restart ${title}` },
		shutdown: { label: 'Shut down', busy: 'Shutting down', done: 'is shut down', of: (title) => `Shut down ${title}` },
		stop: { label: 'Force stop', busy: 'Stopping', done: 'is stopped', of: (title) => `Force stop ${title}` }
	},
	jobs: {
		update: { busy: 'Updating', name: 'Update' },
		rollback: { busy: 'Rolling back', name: 'Rollback' },
		cleanup: { busy: 'Deleting old snapshot', name: 'Cleanup' }
	},
	osUpdate: 'OS update',
	results: {
		done: (count) => `${count} updated`,
		skipped: (count) => `${count} skipped`,
		needs_input: (count) => `${count} to do by hand`,
		rolled_back: (count) => `${count} rolled back`,
		failed: (count) => `${count} failed`,
		interrupted: (count) => `${count} interrupted`
	},
	together: (...parts) => parts.join(', '),
	card: {
		openLink: 'Open',
		openNamed: (title) => `Open ${title}`,
		updateNamed: (title) => `Update ${title}`,
		update: 'Update',
		actions: (title) => `Actions for ${title}`,
		own: 'This app runs here, so it cannot be stopped.',
		addFavorite: 'Add to favorites',
		removeFavorite: 'Remove from favorites',
		cpu: 'CPU',
		ram: 'RAM',
		disk: 'Disk'
	},
	confirmStop: {
		title: (title) => `Force stop ${title}?`,
		text: 'This is like pulling the plug. Anything not yet saved is lost, and databases can be damaged. Shutting down is safer.'
	},
	notices: {
		close: 'Close message',
		undo: 'Undo',
		again: 'Try again',
		service: (vmid) => `Service ${vmid}`,
		mayBeOff: { title: 'is OK to be off', text: 'You will no longer be told when it is off.' },
		noBackup: { title: (count) => (count === 1 ? 'needs no backup' : 'need no backup'), text: 'You will no longer be told about it. Nothing changes in Proxmox.' },
		change: 'You can change this on the page of the service, under “Customize service”.'
	},
	quiet: {
		title: 'Which ones need no backup?',
		text: 'You will no longer be told about them. Nothing changes in Proxmox.',
		all: 'Select all',
		none: 'Select none'
	},
	refused: {
		noService: 'This service does not exist.',
		noAction: 'This action does not exist.',
		noSetting: 'This setting does not exist.',
		pickOne: 'Select at least one service.',
		confirmStop: 'A force stop needs to be confirmed.',
		updating: 'The service is being updated. Wait until that is done.',
		own: 'The app itself runs in this container. It can only be controlled in Proxmox.',
		busy: 'An action is already running for this service.',
		state: 'That is not possible in the current state.',
		notSaved: (problem) => `Not saved. ${problem}.`,
		nothingHappened: (problem) => `${problem}. Nothing has changed.`
	}
} satisfies Texts['services'];
