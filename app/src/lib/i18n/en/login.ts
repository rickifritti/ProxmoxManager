import type { Texts } from '../index.ts';

export default {
	title: 'Sign in',
	slogan: 'Your safety net for updates',
	name: 'Name',
	password: 'Password',
	submit: 'Sign in',
	busy: 'One moment …',
	noUser: 'There is no user yet. Create one on the server:',
	again: 'Please sign in again.',
	unused: 'You have not used Undryx Server here for 7 days, so you have been signed out.',
	demo: 'Demo mode with sample data.',
	missing: 'Enter your name and password.',
	locked: (minutes) => `Too many failed attempts. Try again in ${minutes} min.`,
	wrong: 'Wrong name or password.',
	rules: {
		short: 'The password is too short.',
		long: 'The password is too long.',
		common: 'This password is too common and quickly guessed. Choose another one.',
		different: 'The passwords are different.'
	},
	code: {
		title: 'Enter the code',
		about: 'Open the authenticator app on your phone and enter the code for Undryx Server. Older entries are still called ProxmoxManager there.',
		label: 'Code from the app',
		aboutRecovery: 'Enter one of the codes you saved during setup. Each one works only once.',
		recovery: 'Recovery code',
		useRecovery: 'No phone at hand?',
		usePhone: 'Use the code from the app instead',
		back: 'Back',
		missing: 'Enter the code.',
		wrong: 'The code is wrong or has already been used. Wait for the next one.',
		expired: 'That took too long. Please sign in again.'
	},
	console: {
		password: (min) => `Password (at least ${min} characters): `,
		again: 'Repeat the password: ',
		noName: 'The name is missing or too long.',
		factor: 'Two-factor sign-in is on. Turn it off, for example because the phone is gone? [y/N] ',
		factorOff: 'Two-factor sign-in is off now.',
		finished: (name) => `Done. ${name} can sign in now.`
	}
} satisfies Texts['login'];
