/* What app.js says. Everything else stands in index.html. */
window.TEXTS = {
	/* Screens of the preview, for those who cannot see them */
	names: {
		start: 'Overview with four problems', gestartet: 'Overview, Paperless is starting', suche: 'Search with the result “Restart Jellyfin”',
		'dienst-103': 'Page of Vaultwarden', 'dienst-104': 'Page of Jellyfin', 'dienst-201': 'Page of Paperless', 'dienst-202': 'Page of Immich',
		backups: 'Backups of all services', aufgaben: 'Tasks', speicher: 'Storage with forecast', netzwerk: 'Network with all IPs',
		einstellungen: 'Settings', konto: 'Account with two-factor sign-in and devices', helfer: 'Update Agent', push: 'Examples of messages on the phone', 'push-an': 'Setting up notifications', zeitplaene: 'Schedule with history',
		os: 'OS updates', luecken: 'OS updates with the vulnerabilities of Grafana', updates: 'Updates for five apps',
		'gewaehlt-1': 'Mealie is selected', gewaehlt: 'Mealie and Immich are selected', lauf: 'The update is running', fertig: 'Two apps have been updated'
	},
	/* Guided ways through the preview: title, then one sentence per screen */
	tasks: {
		update: ['Update apps', 'Open “Updates”.', 'Select Mealie.', 'Now Immich too. You can see how each one is backed up first.', 'Click “Update now”.', 'The update is running: check, back up, update, health check.', 'Done, both apps are up to date. Feel free to look around.'],
		start: ['Start a service', 'Paperless is down. Click “Start”.', 'Paperless is starting, one problem less.'],
		holes: ['See vulnerabilities', 'Open the “OS” tab.', 'Expand the vulnerabilities of Grafana.', 'Every vulnerability with its score. One of them is already being exploited.'],
		schedule: ['Schedule with history', 'Open “Schedules”.', 'Every dot is a run: green worked, the red cross failed.'],
		push: ['Push to your phone', 'Open the settings at the top right.', 'Open “Notifications”.', 'This is what the messages look like. Click “Turn on”.', 'Three steps, then they arrive.']
	},
	free: 'You are free to explore.',
	/* The button shows what you get */
	theme: { hell: ['Light', 'Show the app in light colors'], dunkel: ['Dark', 'Show the app in dark colors'] },
	/* What happens during an update */
	run: {
		checking: 'Checking …', checked: 'New version found', saving: 'Creating snapshot …', saved: 'Snapshot is ready',
		updating: 'Updating …', updated: 'New version installed', asking: 'Does the service respond?', answers: 'Service responds', silent: 'No response',
		restoring: 'Restoring snapshot …', restored: 'Snapshot restored', undoing: 'Being undone …', undone: 'Undone',
		way: 'If something goes wrong', wayBack: 'Back to the snapshot'
	},
	/* State of the service meanwhile */
	service: { old: '2.20.1 is running', updating: 'being updated', starting: 'starting', fresh: '2.20.3 is running', silent: 'does not respond', restoring: 'being restored', back: '2.20.1 is running again' },
	ends: {
		good: ['The service responds, the update is done. ProxmoxManager keeps the snapshot for another 7 days.', 'If you notice something later, you roll back with one click.'],
		bad: ['The service does not respond. ProxmoxManager restores the snapshot and lets you know.', 'This happens by itself for scheduled app updates with a snapshot, if you turn it on in the schedule. After an update by hand, one click is enough.']
	},
	/* How it works together: button, text, state of the service that it is about */
	cases: {
		look: ['Have a look', 'You open the address in your browser. ProxmoxManager only asks one host, here pve-1, which answers for the whole cluster. If it cannot be reached, pve-2 steps in.', ''],
		start: ['Start', 'You start Grafana on your phone. ProxmoxManager passes this on to the Proxmox API, which starts the container.', 'starting'],
		update: ['Update', 'This is done by the Update Agent on the host where the container is. It backs up Immich first, then the update runs inside the container.', 'update'],
		push: ['Message', 'Jellyfin goes down. ProxmoxManager learns this from the Proxmox API and tells your phone through ntfy, even when you are out. You do not have to open anything on your router.', 'down'],
		versions: ['New versions', 'ProxmoxManager looks for them on GitHub and at some package sources. If you turn on the expert view, it asks OSV.dev for vulnerabilities.', '']
	},
	running: 'running',
	spare: 'Fallback',
	features: {
		zeitplaene: ['Schedules with history', 'Daily, weekly or monthly. The timeline shows every run and the next date.'],
		backups: ['Backup status', 'What failed or is too old is at the top.'],
		suche: ['A search that acts', 'Type “restart jelly”, press Enter, Jellyfin restarts.'],
		luecken: ['Vulnerabilities in view', 'The expert view shows which vulnerabilities an OS update fixes and which are already being exploited.'],
		speicher: ['Storage with forecast', 'You see when a storage will be full.'],
		netzwerk: ['All IPs on one page', 'Duplicate ones stand out at once.'],
		push: ['Messages on your phone', 'When a service goes down or a backup fails.']
	},
	copy: { now: 'Copy', done: 'Copied', marked: 'Selected' }
};
