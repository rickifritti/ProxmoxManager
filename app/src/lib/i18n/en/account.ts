import type { Texts } from '../index.ts';

export default {
	title: 'Account',
	state: { on: 'Signs in with password and a code from the phone', off: 'Signs in with password only' },
	signedInAs: 'Signed in as',
	signOut: 'Sign out',
	currentPassword: 'Current password',
	failed: 'That did not work. Please try again.',
	noPassword: 'Enter your current password.',
	wrongPassword: 'The current password is wrong.',
	password: {
		title: 'Password',
		about: 'When you change it, all other devices are signed out.',
		open: 'Change password',
		next: 'New password',
		hint: (min) => `At least ${min} characters`,
		again: 'Repeat the new password',
		save: 'Change',
		same: 'This is your current password. Choose another one.',
		done: 'The password is changed. All other devices are signed out.'
	},
	factor: {
		title: 'Two-factor sign-in',
		about: 'After the password, the app also asks for a code from your phone. Knowing your password alone is then not enough to get in.',
		apps: 'This works with any authenticator app, for example Apple Passwords, Google Authenticator, Aegis or 2FAS.',
		since: (date) => `On since ${date}`,
		codesLeft: (count) => (count === 1 ? '1 recovery code left' : `${count} recovery codes left`),
		noCodes: 'No recovery codes left. Create new ones, otherwise only the console of the container helps without your phone.',
		setUp: 'Set up',
		renew: 'New recovery codes',
		off: 'Turn off',
		setup: {
			title: 'Set up two-factor sign-in',
			password: 'Enter your current password first.',
			next: 'Next',
			scan: 'Scan the code with the authenticator app on your phone.',
			qr: 'QR code for the authenticator app',
			here: 'Open in an app on this device',
			byHand: 'Enter the key manually',
			key: 'Key',
			enter: 'Then enter the code that the app shows',
			finish: 'Turn on',
			wrong: 'The code is wrong. If the next one does not work either, the clock of the Proxmox host or the phone may be off.',
			expired: 'That took too long. Close the window and start again.',
			already: 'Two-factor sign-in is already on. Reload the page.'
		},
		codes: {
			title: 'Recovery codes',
			on: 'Two-factor sign-in is on.',
			about: 'If you cannot access your phone, sign in with one of these codes. Each one works only once. They are only shown now. Do not keep them on the phone.',
			saved: 'I have saved them'
		},
		renewing: { title: 'New recovery codes', about: 'The old codes will stop working.', submit: 'Create' },
		turningOff: { title: 'Turn off two-factor sign-in', about: 'After that, your password is enough to sign in again.', submit: 'Turn off' },
		code: 'Code from the app or a recovery code',
		notOn: 'Two-factor sign-in is not on. Reload the page.'
	},
	devices: {
		title: 'Signed-in devices',
		about: 'A sign-in lasts 30 days. A device that you do not use for 7 days is signed out earlier. Just leaving a page open does not count as use.',
		unknown: 'Unknown device',
		current: 'This device',
		seen: (moment) => `Last active: ${moment}`,
		since: (moment) => `Signed in: ${moment}`,
		end: 'Sign out',
		endNamed: (device) => `Sign out ${device}`,
		endOthers: 'Sign out all other devices',
		ended: (count) => (count === 1 ? '1 device is signed out.' : `${count} devices are signed out.`)
	}
} satisfies Texts['account'];
