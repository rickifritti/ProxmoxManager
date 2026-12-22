#!/bin/sh
# "update": brings the app to the latest release on GitHub.
[ "$(id -u)" = 0 ] || { echo "Bitte als root ausführen." >&2; exit 1; }
exec 9> /run/proxmoxmanager-update.lock
flock -n 9 || { echo "Es läuft schon ein Update." >&2; exit 1; }
exec /opt/proxmoxmanager/current/node/bin/node /opt/proxmoxmanager/current/container/update.mjs
