#!/bin/sh
# "update": brings the app to the latest release on GitHub, see update.mjs.
# shellcheck source=deploy/container/texts.sh
. /opt/proxmoxmanager/current/container/texts.sh
[ "$(id -u)" = 0 ] || { text not_root >&2; exit 1; }
# With a stricter mask in the console, the app could not read its own new files.
umask 022
exec 9> /run/proxmoxmanager-update.lock
flock -n 9 || { text updating >&2; exit 1; }
exec /opt/proxmoxmanager/current/node/bin/node /opt/proxmoxmanager/current/container/update.mjs
