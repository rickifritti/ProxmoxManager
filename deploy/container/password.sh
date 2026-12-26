#!/bin/sh
# "proxmoxmanager-password", in German also "proxmoxmanager-passwort": creates a login or changes its password.
# shellcheck source=deploy/container/texts.sh
. /opt/proxmoxmanager/current/container/texts.sh
[ "$(id -u)" = 0 ] || { text not_root >&2; exit 1; }
cd /opt/proxmoxmanager/current || exit 1
exec runuser -u proxmoxmanager -- env DATA_DIR=/var/lib/proxmoxmanager APP_LANGUAGE="$UI" node/bin/node scripts/set-password.ts
