import type { Texts } from '../index.ts';
import { pluralOf } from '../plural.ts';

const plural = pluralOf('en');

export default {
	headline: {
		problems: (count) => plural(count, { one: '1 problem found', other: `${count} problems found` }),
		services: (count) => plural(count, { one: '1 service with problems', other: `${count} services with problems` }),
		nothing: 'No services visible',
		good: 'Everything is running'
	},
	quorum: { title: 'The cluster has no quorum', text: 'Too many hosts are missing. Until they are back, nothing can be started or changed.' },
	hostOffline: {
		title: (host) => `Host ${host} is offline`,
		text: (count) =>
			count === 0
				? 'No service runs on it.'
				: plural(count, { one: '1 service on it is probably unreachable.', other: `${count} services on it are probably unreachable.` })
	},
	unknown: { title: (service) => `${service}: state unknown`, text: (host) => `Host ${host} is up but reports no state for this service.` },
	down: { title: (service) => `${service} is not running`, text: 'The service should start automatically, but it is off.' },
	disk: { title: (service) => `${service}: disk almost full`, text: (share) => `${share} is in use. When the disk is full, the service can fail.` },
	pool: {
		title: (host) => `${host} is running low on storage`,
		data: (share) => `${share} of the storage is in use. When the pool is full, all services on it can fail.`,
		meta: (share) => `${share} of the metadata is in use. When the pool is full, all services on it can fail.`
	},
	poolError: { title: (host) => `Storage on ${host} cannot be read`, text: 'It is currently unknown how full the thin pool is.' },
	backupJob: { title: (host) => `The backup job on ${host} failed`, text: 'It stopped before any service was backed up.' },
	backupFailed: {
		one: (service) => `${service}: backup failed`,
		many: (count) => `${count} backups failed`,
		noneBefore: 'The app found no older backup.',
		goodBefore: 'An older backup succeeded.'
	},
	backupMissing: {
		none: (service) => `${service}: no backup yet`,
		gone: (service) => `${service}: backup file missing`,
		old: (service) => `${service}: backup too old`,
		many: (count) => `${count} services without a recent backup`,
		notInLogs: 'There is none in the Proxmox logs.',
		notOnStorage: 'The last backup succeeded, but its file is no longer on any storage.',
		age: (days) => plural(days, { one: 'The latest one is 1 day old.', other: `The latest one is ${days} days old.` })
	},
	schedulesMissed: 'Scheduled updates did not start',
	proxmox: {
		unreachable: { title: 'Proxmox cannot be reached', hint: 'Check that the hosts are switched on and respond on the network.' },
		certificate: { title: 'The Proxmox certificate is not trusted', hint: 'Add the CA of your cluster. The guide is in docs/installation.md.' },
		auth: { title: 'Proxmox rejects the API token', hint: 'The token is wrong, expired or deleted. Create a new one.' },
		forbidden: { title: 'The API token lacks privileges', hint: 'It needs VM.Audit, Sys.Audit and Datastore.Audit, and VM.PowerMgmt to control services.' },
		timeout: { title: 'Proxmox responds too slowly', hint: 'The hosts may be under heavy load. Try again in a moment.' },
		node: { title: 'The host does not respond', hint: 'The cluster is up, but this one host cannot be reached.' },
		other: { title: 'Proxmox reports an error', hint: 'The original message helps to find the cause.' }
	},
	internal: 'Internal error, see the log of the app.',
	power: {
		locked: { title: 'The service is locked right now', hint: (reason) => `${reason} Try again afterwards.` },
		noShutdown: { title: 'The service does not respond to the shutdown', hint: 'It is still running. Wait a little longer, or force stop it.' },
		changed: { title: 'The state has already changed', hint: 'Someone else was faster. Nothing has happened.' },
		quorum: { title: 'The cluster has no quorum', hint: 'Too many hosts are missing. This is not possible until they are back.' },
		memory: { title: 'The host does not have enough free RAM', hint: 'Stop another service and try again.' },
		forbidden: { title: 'The API token may not control services', hint: 'Add VM.PowerMgmt to its role.' },
		maybeSent: 'The request may have arrived anyway. Check the state.',
		noStop: { title: 'Stopping failed', hint: 'The original message helps to find the cause.' },
		noStart: { title: 'The service could not start', hint: 'The cause is usually in the log under “Tasks”.' }
	},
	locks: {
		backup: 'A backup is running.',
		snapshot: 'A snapshot is being created.',
		'snapshot-delete': 'A snapshot is being deleted.',
		rollback: 'A rollback is running.',
		migrate: 'The service is moving to another host.',
		create: 'The service is being created.',
		clone: 'The service is being cloned.',
		disk: 'Work on the disk is in progress.'
	},
	otherLock: (lock) => `Proxmox has locked the service (${lock}).`
} satisfies Texts['messages'];
