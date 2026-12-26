/**
 * What "update" says in the console. German is the reference, like in the app.
 * The problems are the same texts as version.container there, because the app
 * shows them too. To add a language: copy en, translate it and enter it below.
 */
const de = {
	current: (/** @type {string} */ version) => `ProxmoxManager ist aktuell (${version}).`,
	updating: (/** @type {string} */ from, /** @type {string} */ to) => `Update von ${from} auf ${to}`,
	download: 'Herunterladen und prüfen …',
	backup: 'Datenbank sichern und neu starten …',
	back: (/** @type {string} */ version, /** @type {string} */ old) => `Version ${version} startet nicht. Zurück auf ${old} …`,
	finished: (/** @type {string} */ version) => `Fertig. ProxmoxManager ${version} läuft.`,
	agent: 'Der Update Agent hat sich auch geändert. Die Befehle für jeden Proxmox-Host findest du in ProxmoxManager unter „Einstellungen“ > „Update Agent“.',
	aborted: (/** @type {string} */ reason) => `Abbruch: ${reason}`,
	problems: {
		unknownVersion: (/** @type {string} */ version) => `Unbekannte Version: ${version}`,
		noRelease: 'Auf GitHub gibt es kein passendes Release, oder das Projekt ist nicht öffentlich.',
		limit: 'GitHub lässt gerade keine weiteren Anfragen zu. Versuche es in einer Stunde noch einmal.',
		github: (/** @type {string} */ status) => `GitHub antwortet mit ${status}.`,
		repo: (/** @type {string} */ folder) => `${folder}/repo ist ungültig.`,
		tag: (/** @type {string} */ tag) => `Das neueste Release hat keine gültige Version: ${tag}`,
		signature: 'Die Signatur fehlt oder stimmt nicht. Es wurde nichts geändert.',
		checksum: 'Die Prüfsumme stimmt nicht. Es wurde nichts geändert.',
		content: 'Das Paket enthält eine andere Version. Es wurde nichts geändert.',
		back: (/** @type {string} */ version, /** @type {string} */ cause) => `Das Update hat nicht geklappt, Version ${version} läuft wieder. Ursache: ${cause}. Mehr zeigt: journalctl -u proxmoxmanager -n 50`,
		answer: (/** @type {string} */ status) => `Antwort ${status}`,
		noAnswer: 'keine Antwort'
	}
};

/** @type {typeof de} */
const en = {
	current: (version) => `ProxmoxManager is up to date (${version}).`,
	updating: (from, to) => `Updating from ${from} to ${to}`,
	download: 'Downloading and checking …',
	backup: 'Backing up the database and restarting …',
	back: (version, old) => `Version ${version} does not start. Going back to ${old} …`,
	finished: (version) => `Done. ProxmoxManager ${version} is running.`,
	agent: 'The Update Agent has changed too. You find the commands for every Proxmox host in ProxmoxManager under “Settings” > “Update Agent”.',
	aborted: (reason) => `Stopped: ${reason}`,
	problems: {
		unknownVersion: (version) => `Unknown version: ${version}`,
		noRelease: 'There is no matching release on GitHub, or the project is not public.',
		limit: 'GitHub is not accepting any more requests right now. Try again in an hour.',
		github: (status) => `GitHub responds with ${status}.`,
		repo: (folder) => `${folder}/repo is not valid.`,
		tag: (tag) => `The latest release has no valid version: ${tag}`,
		signature: 'The signature is missing or wrong. Nothing was changed.',
		checksum: 'The checksum is wrong. Nothing was changed.',
		content: 'The package contains a different version. Nothing was changed.',
		back: (version, cause) => `The update did not work, version ${version} is running again. Cause: ${cause}. To see more: journalctl -u proxmoxmanager -n 50`,
		answer: (status) => `response ${status}`,
		noAnswer: 'no response'
	}
};

export const texts = { en, de };
