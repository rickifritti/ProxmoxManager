# shellcheck shell=sh
# Shown when someone opens the console of the container.
if [ -t 1 ] && [ "$(id -u)" = 0 ]; then
	printf '\nProxmoxManager %s' "$(cat /opt/proxmoxmanager/current/VERSION 2>/dev/null)"
	if [ -r /etc/proxmoxmanager/certs/ip ]; then printf ' läuft unter https://%s\n' "$(cat /etc/proxmoxmanager/certs/ip)"
	else printf ' wartet auf eine IP-Adresse. Prüfe das Netzwerk des Containers in Proxmox.\n'; fi
	printf '  update             neueste Version holen\n  proxmoxmanager-passwort  Passwort der App ändern\n  passwd             Passwort von root ändern\n\n'
fi
