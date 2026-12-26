import general from './general.ts';
import login from './login.ts';
import menu from './menu.ts';
import messages from './messages.ts';
import overview from './overview.ts';
import services from './services.ts';
import settings from './settings.ts';
import version from './version.ts';

export default {
	name: 'Deutsch',
	locale: 'de-DE',
	month: 'numeric' as const,
	texts: { general, login, menu, messages, overview, services, settings, version }
};
