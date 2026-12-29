import type { Texts } from '../index.ts';

export default {
	title: 'Update Agent',
	about: 'It runs on every Proxmox host and does the updates there. Here are the commands, ready to copy.',
	values: 'These values are part of all commands. Only change them if they are wrong.',
	ip: 'IP',
	vmid: 'VMID of the container',
	noVmid: 'none',
	hosts: 'Hosts',
	states: {
		current: 'Up to date',
		outdated: 'Needs an update',
		missing: 'Not set up',
		problem: 'Problem',
		offline: 'Host is offline',
		checking: 'Checking …',
		unknown: 'Connected, version unknown'
	},
	fitToken: 'This makes the token match again:',
	tryReinstall: 'If that does not help, reinstall the agent:',
	reinstall: 'Reinstall the agent',
	ipOf: (host) => `IP of ${host}`,
	inShell: (host) => `In Proxmox, click “${host}” and open “Shell”.`,
	inShellPaste: (host) => `In Proxmox, click “${host}”, open “Shell” and paste:`,
	inConsole: 'In Proxmox, click the container of ProxmoxManager and open “Console”.',
	step: (host, number) => `${host}, step ${number}`,
	commandFor: (host) => `Command for ${host}`,
	good: {
		title: 'Good to know',
		duration: 'Installing can take up to 3 minutes without showing anything. It is done when you see “Update Agent OK”.',
		running: 'If an update is running on the host, the command stops. Run it again afterwards.',
		notices: 'This page detects automatically when an agent is up to date.'
	},
	wrong: {
		host: 'The name of the host contains unexpected characters.',
		appIp: 'Enter the IP of ProxmoxManager above, for example 192.168.1.50.',
		vmid: 'Enter the VMID of ProxmoxManager above, for example 150.',
		hostIp: (host) => `Enter the IP of ${host}, for example 192.168.1.11.`
	},
	steps: {
		install: 'Install the agent',
		showsToken: 'At the end, the command shows the token of this host. Copy it for step 2. It is secret.',
		renew: 'Create a new token',
		register: 'Add the host to ProxmoxManager',
		registerAsks: 'The command asks for the token. Paste it there and press Enter.'
	},
	token: {
		own: 'Set up its own token',
		ownAbout: 'This host still has the same token as another one. With its own, only one host is affected if a token gets into the wrong hands.',
		renew: 'Renew the token',
		renewAbout: 'Only needed if someone could have seen the token.',
		between: 'Between step 1 and 2, the host is briefly shown as “Problem” here.'
	},
	rights: {
		title: 'What may the agent do?',
		root: 'It runs as root, so technically it could do anything on the host. The limits listed here are set by its own program, not by Proxmox. It only takes orders from this app.',
		doesTitle: 'What it does',
		does: {
			apps: 'Update apps in containers. For this it starts the command “update” that comes with the container.',
			system: 'Update packages in containers with Debian or Ubuntu',
			restart: 'Restart a container after an OS update if that is needed',
			snapshot: 'Make a snapshot before an update',
			backup: 'Or a backup. Older backups are kept.',
			rollback: 'Roll back to a snapshot that it made itself',
			cleanup: 'Delete its own old snapshots'
		},
		readsTitle: 'What it reads',
		reads: {
			waiting: 'Waiting updates in containers. For this it reloads the package lists there.',
			versions: 'Which app is in a container, and its version',
			crashed: 'Whether services in the container have crashed, before and after an update',
			host: 'Waiting updates on the host',
			log: 'The last 200 log lines of a container, when you open them',
			containers: 'Which containers there are, their settings and snapshots',
			storage: 'The free storage',
			backups: 'Which services have backup files, and from when. It does not read what is in them.'
		},
		neverTitle: 'What it does not do',
		never: [
			'Accept arbitrary commands',
			'Install anything on the host',
			'Delete backups or your own snapshots',
			'Touch the container of ProxmoxManager'
		],
		key: {
			title: 'The API key of the app',
			about: 'The app uses it to ask Proxmox directly, without the agent. These limits are set by Proxmox itself.',
			used: {
				'VM.Audit': 'View containers and VMs',
				'Sys.Audit': 'View hosts, tasks and their logs',
				'Datastore.Audit': 'View storage',
				'VM.PowerMgmt': 'Start, stop and restart containers and VMs',
				'SDN.Audit': 'View bridges'
			},
			more: 'The key may do even more, which the app does not need:',
			unknown: 'The rights could not be read right now.'
		}
	}
} satisfies Texts['agent'];
