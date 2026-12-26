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
		notices: 'This page notices by itself when an agent is up to date.'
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
	}
} satisfies Texts['agent'];
