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
	wrong: 'Wrong name or password.'
} satisfies Texts['login'];
