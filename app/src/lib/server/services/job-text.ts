import type { HelperJob, Problem } from '../../types.ts';
import { HelperError, type HelperErrorKind } from '../helper/source.ts';

type Text = [title: string, hint: string];

/** The fixed error codes of the helper, in plain words. */
const texts: Record<string, Text> = {
	needs_input: ['Bitte selbst machen', 'Dieses Update stellt Fragen, die nur du beantworten kannst. Öffne die Konsole des Containers in Proxmox und gib dort „update“ ein.'],
	interrupted: ['Das Update wurde unterbrochen', 'Der Helfer wurde mittendrin beendet. Prüfe, ob der Dienst läuft. Von selbst startet das Update nicht neu.'],
	own_container: ['Hier läuft die App selbst', 'Ihren eigenen Container aktualisiert die App nie.'],
	not_here: ['Der Container ist nicht auf diesem Host', 'Vielleicht ist er gerade umgezogen. Versuche es gleich noch einmal.'],
	not_community: ['Dieser Container lässt sich nicht aktualisieren', 'Er stammt nicht aus den Community Scripts.'],
	not_running: ['Der Dienst läuft nicht', 'Starte ihn zuerst, dann klappt das Update.'],
	locked: ['Der Dienst ist gerade gesperrt', 'Proxmox arbeitet noch daran, zum Beispiel an einem Backup. Versuche es danach noch einmal.'],
	unknown_system: ['Das System im Container ist unbekannt', 'Aktualisiere ihn in der Konsole von Proxmox.'],
	bind_mount: ['Ein Snapshot geht hier nicht', 'Der Container nutzt einen Ordner vom Host. Wähle stattdessen „Backup“.'],
	storage_missing: ['Der Speicher für Backups ist nicht erreichbar', 'Prüfe in Proxmox, ob er aktiv ist.'],
	pool_full: ['Zu wenig Speicher für ein sicheres Update', 'Der Thin-Pool liegt über dem Grenzwert. Schaffe erst Platz, sonst können alle Dienste darauf ausfallen.'],
	pool_unknown: ['Der freie Speicher ist unbekannt', 'Der Füllstand des Thin-Pools war nicht lesbar. Deshalb ist nichts passiert.'],
	no_updater: ['Der Update-Befehl fehlt', 'Im Container gibt es kein /usr/bin/update, oder er antwortet nicht.'],
	retired_source: ['Der Update-Befehl ist veraltet', 'Er zeigt auf eine abgeschaltete Adresse und täte nichts. Wie du ihn reparierst, steht in docs/update-helfer.md.'],
	backup_failed: ['Die Sicherung hat nicht geklappt', 'Deshalb ist das Update nicht gestartet. Am Dienst hat sich nichts geändert.'],
	too_small: ['Der Container ist zu klein für dieses Update', 'Gib ihm in Proxmox mehr RAM oder Kerne und versuche es noch einmal.'],
	disk_full: ['Im Container ist kaum noch Platz', 'Vergrößere seine Platte in Proxmox oder räume auf.'],
	timeout: ['Das Update hat zu lange gedauert', 'Nach einer Stunde ist Schluss. Prüfe, ob der Dienst noch läuft.'],
	killed: ['Das Update wurde abgebrochen', 'Oft reicht dafür der RAM nicht. Prüfe, ob der Dienst noch läuft.'],
	update_failed: ['Das Update ist fehlgeschlagen', 'Die Ursache steht am Ende des Protokolls.'],
	not_answering: ['Der Dienst antwortet nicht', 'Das Update lief durch, aber unter der Adresse für den Funktionscheck kommt nichts Brauchbares.'],
	snapshot_missing: ['Den Snapshot gibt es nicht mehr', 'Er wurde inzwischen gelöscht. Zurückrollen geht damit nicht.'],
	rollback_failed: ['Das Zurückrollen hat nicht geklappt', 'Prüfe in Proxmox, ob der Dienst läuft und der Snapshot noch da ist.'],
	rolled_back: ['Update hat nicht geklappt, alte Version läuft wieder', 'Der Dienst hat danach nicht mehr geantwortet. Die App ist deshalb automatisch auf den Snapshot zurückgegangen.'],
	rolled_back_down: ['Läuft auch nach dem Zurückrollen nicht', 'Nach dem Update hat er nicht mehr geantwortet, und mit der alten Version auch nicht. Sieh bitte selbst nach.'],
	auto_rollback_failed: ['Läuft nicht, und das Zurückrollen hat nicht geklappt', 'Nach dem Update antwortet der Dienst nicht mehr. Prüfe in Proxmox, ob der Container läuft und der Snapshot noch da ist.'],
	log_stopped: ['Der Dienst läuft nicht', 'Sein Log ist erst wieder lesbar, wenn er läuft.'],
	log_failed: ['Das Log ist nicht lesbar', 'Der Container antwortet nicht, oder er führt kein Log.'],
	cleanup_failed: ['Der alte Snapshot ließ sich nicht löschen', 'Die App versucht es später noch einmal. Du kannst ihn auch in Proxmox löschen.'],
	os_unsupported: ['Das geht hier nicht', 'OS-Updates kann die App bisher nur mit Debian und Ubuntu.'],
	restart_failed: ['Der Neustart hat nicht geklappt', 'Die Pakete sind aktualisiert. Prüfe, ob der Container läuft, und starte ihn sonst von Hand.'],
	sources_failed: ['Nicht alle Paketquellen haben geantwortet', 'Was ging, ist aktualisiert. Welche Quelle fehlt, steht im Protokoll.'],
	outdated: ['Der Update-Helfer ist zu alt', 'Aktualisiere ihn auf diesem Host. Den Befehl dafür findest du unter „Einstellungen“ > „Update-Helfer“.'],
	busy: ['Auf diesem Host läuft schon ein Update', 'Warte, bis es fertig ist. Vielleicht löscht die App auch nur kurz einen alten Snapshot.'],
	unknown_job: ['Diesen Lauf kennt der Helfer nicht mehr', 'Alte Protokolle räumt er irgendwann weg.'],
	invalid: ['Der Helfer versteht den Auftrag nicht', 'Vermutlich haben App und Helfer verschiedene Stände. Bringe beide auf denselben.']
};
/** Why an update was not undone, although the schedule asks for it */
const noRollbackTexts: Record<string, string> = {
	down_before: 'Automatisch zurückgerollt wurde nicht, weil der Dienst schon vor dem Update nicht geantwortet hat.',
	other_address: 'Automatisch zurückgerollt wurde nicht, weil die Adresse für den Funktionscheck nicht direkt zu diesem Container gehört.',
	still_running: 'Der Dienst läuft trotzdem, deshalb wurde nicht zurückgerollt.',
	unclear: 'Automatisch zurückgerollt wurde nicht, weil unklar war, ob es am Update liegt.'
};
/** The helper tried to repair it, but the service still does not work. */
export const leavesServiceDown = (job: Pick<HelperJob, 'error'>): boolean =>
	job.error === 'rolled_back_down' || job.error === 'auto_rollback_failed';
export const wasUndone = (job: Pick<HelperJob, 'error'>): boolean => job.error === 'rolled_back' || leavesServiceDown(job);

const fallback: Text = ['Im Helfer ist etwas schiefgegangen', 'Die Originalmeldung hilft bei der Suche nach der Ursache.'];

const kinds: Record<Exclude<HelperErrorKind, 'refused'>, Text> = {
	missing: ['Der Update-Helfer fehlt', 'Ohne ihn kann die App keine Container aktualisieren und keine Logs zeigen. Die Befehle zum Einrichten findest du unter „Einstellungen“ > „Update-Helfer“.'],
	unreachable: ['Der Update-Helfer antwortet nicht', 'Prüfe auf dem Host: systemctl status proxmoxmanager-helper'],
	certificate: ['Das Zertifikat des Helfers ist nicht vertrauenswürdig', 'Prüfe HELPER_CA_FILE und die Adresse in HELPERS.'],
	auth: ['Der Update-Helfer lehnt die App ab', 'Token oder Adresse der App stimmen nicht mit seinen Einstellungen überein. Die Befehle zur Reparatur findest du unter „Einstellungen“ > „Update-Helfer“.'],
	other: fallback
};

const problem = ([title, hint]: Text, detail: string): Problem => ({ title, hint, detail });

export function explainJob(job: HelperJob): Problem | null {
	if (!job.error) return null;
	let text = texts[job.error] ?? fallback;
	if (job.type === 'rollback' && job.error === 'interrupted') {
		text = ['Das Zurückrollen wurde unterbrochen', 'Der Helfer wurde mittendrin beendet. Prüfe in Proxmox, ob der Dienst läuft.'];
	} else if (job.type === 'rollback' && job.error === 'not_answering') {
		text = [text[0], 'Zurückgerollt ist er, aber unter der Adresse für den Funktionscheck kommt nichts Brauchbares.'];
	}
	if (job.type === 'cleanup' && job.error === 'interrupted') {
		text = ['Das Aufräumen wurde unterbrochen', 'Die App versucht es später noch einmal.'];
	}
	const why = noRollbackTexts[job.noRollback ?? ''];
	return problem(why ? [text[0], `${text[1]} ${why}`] : text, job.detail ?? job.error);
}

export function explainHelperError(error: unknown): Problem {
	if (!(error instanceof HelperError)) {
		console.error(error);
		return problem(fallback, 'Interner Fehler, siehe Log der App.');
	}
	if (error.kind === 'refused') return problem(texts[error.code ?? ''] ?? fallback, error.message);
	const [title, hint] = kinds[error.kind];
	return problem([title, error.sent ? 'Der Auftrag kam vielleicht trotzdem an. Schau gleich noch einmal nach.' : hint], error.message);
}
