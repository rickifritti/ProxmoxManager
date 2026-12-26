import type { LanguageInfo } from '../index.ts';
import general from './general.ts';
import helper from './helper.ts';
import login from './login.ts';
import menu from './menu.ts';
import messages from './messages.ts';
import overview from './overview.ts';
import schedules from './schedules.ts';
import security from './security.ts';
import services from './services.ts';
import settings from './settings.ts';
import updates from './updates.ts';
import version from './version.ts';

export default {
	name: 'English',
	// Not en-US: the clock has 24 hours, as in Proxmox.
	locale: 'en-GB',
	month: 'short',
	texts: { general, helper, login, menu, messages, overview, schedules, security, services, settings, updates, version }
} satisfies LanguageInfo;
