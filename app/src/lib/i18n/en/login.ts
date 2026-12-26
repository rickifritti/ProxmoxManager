import type { Texts } from '../index.ts';

export default {
	title: 'Sign in',
	name: 'Name',
	password: 'Password',
	submit: 'Sign in',
	busy: 'One moment …',
	noUser: 'There is no user yet. Create one on the server:',
	demo: 'Demo mode with sample data.',
	missing: 'Enter your name and password.',
	locked: (minutes) => `Too many failed attempts. Try again in ${minutes} min.`,
	wrong: 'Wrong name or password.',
	console: {
		password: (min) => `Password (at least ${min} characters): `,
		again: 'Repeat the password: ',
		noName: 'The name is missing or too long.',
		short: 'The password is too short.',
		long: 'The password is too long.',
		common: 'This password is too common and quickly guessed. Choose another one.',
		different: 'The passwords are different.',
		finished: (name) => `Done. ${name} can sign in now.`
	}
} satisfies Texts['login'];
