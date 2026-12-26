import backups from './backups.ts';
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
import storage from './storage.ts';
import tasks from './tasks.ts';
import updates from './updates.ts';
import version from './version.ts';

export default {
	name: 'Deutsch',
	locale: 'de-DE',
	month: 'numeric' as const,
	texts: { backups, general, helper, login, menu, messages, overview, schedules, security, services, settings, storage, tasks, updates, version }
};
