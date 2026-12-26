# shellcheck shell=sh disable=SC1111 # Curly quotes in the texts
# What the commands in the console of the container say, in the language chosen at the installation.
# To add a language: enter it here and copy the function text_en.
LANGUAGES='en de'

text_en() { # which text, values
	case "$1" in
	not_root) echo "Please run this as root." ;;
	updating) echo "An update is already running." ;;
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
	updating) echo "Es läuft schon ein Update." ;;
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
