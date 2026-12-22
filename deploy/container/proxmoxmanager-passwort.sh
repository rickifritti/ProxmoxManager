#!/bin/sh
# Creates a login or changes its password.
[ "$(id -u)" = 0 ] || { echo "Bitte als root ausführen." >&2; exit 1; }
cd /opt/proxmoxmanager/current || exit 1
exec runuser -u proxmoxmanager -- env DATA_DIR=/var/lib/proxmoxmanager node/bin/node scripts/set-password.ts
