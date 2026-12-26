import type { LanguageInfo } from '../index.ts';
import general from './general.ts';
import login from './login.ts';
import menu from './menu.ts';
import messages from './messages.ts';
import overview from './overview.ts';
import services from './services.ts';
import settings from './settings.ts';
import version from './version.ts';

export default {
	name: 'English',
	// Not en-US: the clock has 24 hours, as in Proxmox.
	locale: 'en-GB',
	month: 'short',
	texts: { general, login, menu, messages, overview, services, settings, version }
} satisfies LanguageInfo;
