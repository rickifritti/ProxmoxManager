#!/bin/sh
# Puts the system files of this release in place. Runs in the container for an
# update, and on the Proxmox host for a new container that has never started.
# Usage: apply.sh [root of the container] [owner of its files]
set -eu
ROOT=${1:-}
OWNER=${2:-0}
HERE=$(cd "$(dirname "$0")" && pwd)
UNITS=$ROOT/etc/systemd/system

put() { # mode, source, target
	install -m "$1" -o "$OWNER" -g "$OWNER" "$2" "$3"
}
dir() {
	[ -d "$1" ] || install -d -m 755 -o "$OWNER" -g "$OWNER" "$1"
}
activate() { # unit, target
	dir "$UNITS/$2.wants"
	ln -sfn "/etc/systemd/system/$1" "$UNITS/$2.wants/$1"
	chown -h "$OWNER:$OWNER" "$UNITS/$2.wants/$1"
}

for unit in proxmoxmanager.service proxmoxmanager-setup.service proxmoxmanager-setup.timer proxmoxmanager-update.path proxmoxmanager-update.service proxmoxmanager-packages.path proxmoxmanager-packages.service; do
	put 644 "$HERE/$unit" "$UNITS/$unit"
done
activate proxmoxmanager.service multi-user.target
activate proxmoxmanager-setup.service multi-user.target
activate proxmoxmanager-setup.timer timers.target
dir "$ROOT/usr/local/bin"
put 755 "$HERE/update.sh" "$ROOT/usr/local/bin/update"
# The same command under its German name too, and under the names from before v1.4.1
for name in undryx-password undryx-passwort proxmoxmanager-password proxmoxmanager-passwort; do put 755 "$HERE/password.sh" "$ROOT/usr/local/bin/$name"; done
for name in undryx-tidy undryx-aufraeumen proxmoxmanager-tidy proxmoxmanager-aufraeumen; do put 755 "$HERE/tidy.sh" "$ROOT/usr/local/bin/$name"; done
for name in undryx-agent proxmoxmanager-agent; do put 755 "$HERE/agent.sh" "$ROOT/usr/local/bin/$name"; done
put 644 "$HERE/profile.sh" "$ROOT/etc/profile.d/proxmoxmanager.sh"
