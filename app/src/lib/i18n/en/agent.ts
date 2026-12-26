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
	firstOther: (host) => `Set up ${host} first. The commands are then shown here.`,
	fitToken: 'This makes the token match again:',
	tryReinstall: 'If that does not help, reinstall the agent:',
	reinstall: 'Reinstall the agent',
	ipOf: (host) => `IP of ${host}`,
	inShell: (host) => `In Proxmox, click “${host}” and open “Shell”.`,
	inShellPaste: (host) => `In Proxmox, click “${host}”, open “Shell” and paste:`,
	inConsole: 'In Proxmox, click the container of ProxmoxManager and open “Console”.',
	step: (host, number) => `${host}, step ${number}`,
	stepWithToken: (host, number) => `${host}, step ${number} with your own token`,
	commandFor: (host) => `Command for ${host}`,
	otherWay: 'Does that not work? Paste the token yourself',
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
		installAsks: 'The command asks for the token. “Show token” above shows it to you.',
		installFetches: (address) =>
			`The command gets the token from ${address}. At “Are you sure you want to continue connecting”, type “yes”. If it asks for a password, it means the root password of ${address}.`,
		register: 'Add the host to ProxmoxManager',
		registerAsks: 'The command asks for the token. Paste it there and press Enter.',
		showToken: 'Show and copy the token',
		showTokenHint: 'It is secret. You only need it for the next step.',
		wrongToken: 'This is not the token. Nothing was changed.'
	},
	token: {
		open: 'Show token',
		title: 'Token of the Update Agent',
		label: 'Token',
		use: 'Only paste it into the shell of your Proxmox hosts. All hosts use the same one.',
		closes: (seconds) => `This window closes in ${seconds} s.`,
		secret: 'It is secret. So please enter your password for ProxmoxManager again.',
		password: 'Password',
		show: 'Show',
		failed: 'That did not work. Try again.',
		noPassword: 'Enter your password.',
		wrongPassword: 'Wrong password.',
		none: 'No Update Agent has been added yet.'
	}
} satisfies Texts['agent'];
