import type { LanguageInfo } from '../index.ts';
import account from './account.ts';
import agent from './agent.ts';
import backups from './backups.ts';
import charts from './charts.ts';
import general from './general.ts';
import helper from './helper.ts';
import host from './host.ts';
import login from './login.ts';
import menu from './menu.ts';
import messages from './messages.ts';
import network from './network.ts';
import notify from './notify.ts';
import overview from './overview.ts';
import report from './report.ts';
import schedules from './schedules.ts';
import security from './security.ts';
import service from './service.ts';
import services from './services.ts';
import settings from './settings.ts';
import storage from './storage.ts';
import tasks from './tasks.ts';
import updates from './updates.ts';
import version from './version.ts';

export default {
	name: 'English',
	// Not en-US: the clock has 24 hours, as in Proxmox.
	locale: 'en-GB',
	month: 'short',
	texts: { account, agent, backups, charts, general, helper, host, login, menu, messages, network, notify, overview, report, schedules, security, service, services, settings, storage, tasks, updates, version }
} satisfies LanguageInfo;
