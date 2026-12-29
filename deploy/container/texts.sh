# shellcheck shell=sh disable=SC1111 # Curly quotes in the texts
# What the commands in the console of the container say, in the language chosen at the installation.
# To add a language: enter it here and copy the function text_en.
LANGUAGES='en de'

text_en() { # which text, values
	case "$1" in
	not_root) echo "Please run this as root." ;;
	updating) echo "An update is already running." ;;
	agent_usage) echo "Usage: proxmoxmanager-agent <name of the host> <IP of the host>. The full command is in the app under “Settings” > “Update Agent”." ;;
	wrong_token) echo "This is not the token. Nothing was changed." ;;
	agent_done) echo "Done. ProxmoxManager now uses the Update Agent on $2." ;;
	tidy_kept) echo "Stays on, because you have set it up yourself: $2" ;;
	tidy_ssh) echo "SSH is on. If you do not need it: systemctl disable --now ssh.service ssh.socket" ;;
	tidy_nothing) echo "There is nothing left to tidy up here." ;;
	tidy_plan) echo "ProxmoxManager does not need everything that Debian starts here. This would change:" ;;
	tidy_mail) echo "  - Turn off the mail server (postfix)" ;;
	tidy_cron) echo "  - Turn off cron. Debian does its own jobs here without it" ;;
	tidy_timers) echo "  - Turn off jobs without use here: $2" ;;
	tidy_sources) echo "  - Get Debian packages over https instead of http" ;;
	tidy_network) echo "  - Forward nothing for others and refuse redirects from the network" ;;
	tidy_journal) echo "  - Limit the log to 200 MB" ;;
	tidy_console) echo "  - Sign out of this console after 15 minutes without input" ;;
	tidy_ask) echo "Do this now? [y/N]: " ;;
	tidy_no) echo "Nothing was changed." ;;
	tidy_sources_failed) echo "The Debian packages did not load over https, so that stays as it was." ;;
	tidy_done) echo "Done." ;;
	tidy_back) echo "To turn it on again: systemctl enable --now $2" ;;
	running) echo "ProxmoxManager $2 is running at https://$3" ;;
	no_address) echo "ProxmoxManager $2 is waiting for an IP address. Check the network of the container in Proxmox." ;;
	commands)
		echo "  update                   get the latest version"
		echo "  proxmoxmanager-password  change the password of the app"
		echo "  passwd                   change the password of root"
		;;
	esac
}
text_de() {
	case "$1" in
	not_root) echo "Bitte als root ausführen." ;;
	updating) echo "Es läuft bereits ein Update." ;;
	agent_usage) echo "Aufruf: proxmoxmanager-agent <Name des Hosts> <IP des Hosts>. Der fertige Befehl steht in der App unter „Einstellungen“ > „Update Agent“." ;;
	wrong_token) echo "Das ist nicht der Token. Es wurde nichts geändert." ;;
	agent_done) echo "Fertig. ProxmoxManager nutzt jetzt den Update Agent auf $2." ;;
	tidy_kept) echo "Bleibt an, weil du es selbst eingerichtet hast: $2" ;;
	tidy_ssh) echo "SSH ist an. Wenn du es nicht brauchst: systemctl disable --now ssh.service ssh.socket" ;;
	tidy_nothing) echo "Hier gibt es nichts mehr aufzuräumen." ;;
	tidy_plan) echo "ProxmoxManager braucht nicht alles, was Debian hier startet. Das würde sich ändern:" ;;
	tidy_mail) echo "  - Mailserver abschalten (postfix)" ;;
	tidy_cron) echo "  - Cron abschalten. Debian erledigt seine eigenen Aufgaben hier ohne" ;;
	tidy_timers) echo "  - Aufgaben ohne Nutzen abschalten: $2" ;;
	tidy_sources) echo "  - Debian-Pakete über https statt http holen" ;;
	tidy_network) echo "  - Nichts für andere weiterleiten und Umleitungen aus dem Netzwerk ablehnen" ;;
	tidy_journal) echo "  - Log auf 200 MB begrenzen" ;;
	tidy_console) echo "  - Diese Konsole nach 15 Minuten ohne Eingabe abmelden" ;;
	tidy_ask) echo "Jetzt ändern? [j/N]: " ;;
	tidy_no) echo "Es wurde nichts geändert." ;;
	tidy_sources_failed) echo "Über https ließen sich die Debian-Pakete nicht laden, deshalb bleibt das wie bisher." ;;
	tidy_done) echo "Fertig." ;;
	tidy_back) echo "Wieder einschalten: systemctl enable --now $2" ;;
	running) echo "ProxmoxManager $2 läuft unter https://$3" ;;
	no_address) echo "ProxmoxManager $2 wartet auf eine IP-Adresse. Prüfe das Netzwerk des Containers in Proxmox." ;;
	commands)
		echo "  update                   neueste Version holen"
		echo "  proxmoxmanager-passwort  Passwort der App ändern"
		echo "  passwd                   Passwort von root ändern"
		;;
	esac
}
text() { "text_$UI" "$@"; }

# Up to v1.0.0 there was only German, and nothing was written down.
UI=$(cat /etc/proxmoxmanager/language 2> /dev/null || echo de)
case " $LANGUAGES " in
*" $UI "*) ;;
*) UI=en ;;
esac
