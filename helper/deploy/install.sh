#!/bin/sh
# Installs or updates the helper on ONE Proxmox host. Run as root on that host.
# Usage: sh install.sh <IP of this host> <IP of the app container> <VMID of the app container>
# The app puts APP_LANGUAGE=… in front, otherwise the language of the shell counts.
set -eu

# To add a language: enter it here and copy the function text_en.
LANGUAGES='en de'
text_en() { # which text, values
	case "$1" in
	abort) echo "Stopped: $2" ;;
	usage) echo "Usage: sh install.sh <IP of this host> <IP of the app> <VMID of the app>" ;;
	no_ip) echo "$2 is not an IPv4 address" ;;
	no_vmid) echo "$2 is not a VMID" ;;
	not_root) echo "Please run this as root" ;;
	no_proxmox) echo "This is not a Proxmox host" ;;
	no_nft) echo "nftables is missing: apt install nftables" ;;
	other_host) echo "$2 does not belong to this host" ;;
	no_program) echo "The file proxmoxmanager-helper is missing next to this script" ;;
	port) echo "Port $2 is already in use" ;;
	busy) echo "An update is running right now. Wait until it is done." ;;
	finished)
		echo "Update Agent OK: $2, only reachable from $3."
		echo "The token is in $4. All hosts need the same one."
		;;
	esac
}
text_de() {
	case "$1" in
	abort) echo "Abbruch: $2" ;;
	usage) echo "Aufruf: sh install.sh <IP dieses Hosts> <IP der App> <VMID der App>" ;;
	no_ip) echo "$2 ist keine IPv4-Adresse" ;;
	no_vmid) echo "$2 ist keine VMID" ;;
	not_root) echo "Bitte als root ausführen" ;;
	no_proxmox) echo "Das ist kein Proxmox-Host" ;;
	no_nft) echo "nftables fehlt: apt install nftables" ;;
	other_host) echo "$2 gehört nicht zu diesem Host" ;;
	no_program) echo "Die Datei proxmoxmanager-helper fehlt neben diesem Skript" ;;
	port) echo "Port $2 ist schon belegt" ;;
	busy) echo "Gerade läuft ein Update. Warte, bis es fertig ist." ;;
	finished)
		echo "Update Agent OK: $2, nur für $3 erreichbar."
		echo "Der Token liegt in $4. Alle Hosts brauchen denselben."
		;;
	esac
}
UI=${APP_LANGUAGE:-${LC_ALL:-${LANG:-}}}
UI=${UI%%[_.]*}
case " $LANGUAGES " in
*" $UI "*) ;;
*) UI=en ;;
esac
text() { "text_$UI" "$@"; }

[ $# -eq 3 ] || { text usage >&2; exit 1; }
HOST_IP=$1 APP_IP=$2 OWN_VMID=$3
PORT=8010
HERE=$(cd "$(dirname "$0")" && pwd)
CONF=/etc/proxmoxmanager-helper

is_ip() { printf '%s' "$1" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$'; }
stop() { text abort "$(text "$@")" >&2; exit 1; }

is_ip "$HOST_IP" || stop no_ip "$HOST_IP"
is_ip "$APP_IP" || stop no_ip "$APP_IP"
printf '%s' "$OWN_VMID" | grep -Eq '^([1-9][0-9]{2,8}|keine)$' || stop no_vmid "$OWN_VMID"
[ "$(id -u)" = 0 ] || stop not_root
[ -x /usr/sbin/pct ] || stop no_proxmox
[ -x /usr/sbin/nft ] || stop no_nft
ip -o addr show | grep -qF " $HOST_IP/" || stop other_host "$HOST_IP"
[ -f "$HERE/proxmoxmanager-helper" ] || stop no_program

# The firewall rule of a running helper drops this request, so it is only sent without one, and never waits long.
if ! systemctl is-active -q proxmoxmanager-helper && curl -s -o /dev/null --connect-timeout 3 --max-time 5 "http://$HOST_IP:$PORT"; then
	stop port "$PORT"
fi

if systemctl is-active -q proxmoxmanager-helper && grep -qs '"state":"running"' /var/lib/proxmoxmanager-helper/*.json; then
	stop busy
fi

install -d -m 700 "$CONF"
umask 077
if [ -f "$HERE/token" ]; then
	install -m 600 "$HERE/token" "$CONF/token"
elif [ ! -f "$CONF/token" ]; then
	od -An -N32 -tx1 /dev/urandom | tr -d ' \n' > "$CONF/token"
fi
cat > "$CONF/env" <<EOF
LISTEN=$HOST_IP:$PORT
APP_IP=$APP_IP
OWN_VMID=$OWN_VMID
EOF
sed -e "s/@PORT@/$PORT/g" -e "s/@APP_IP@/$APP_IP/g" "$HERE/firewall.nft" > "$CONF/firewall.nft"

install -m 755 "$HERE/proxmoxmanager-helper" /usr/local/sbin/proxmoxmanager-helper.new
mv /usr/local/sbin/proxmoxmanager-helper.new /usr/local/sbin/proxmoxmanager-helper
install -m 644 "$HERE/proxmoxmanager-helper.service" /etc/systemd/system/proxmoxmanager-helper.service
systemctl daemon-reload
systemctl enable proxmoxmanager-helper
systemctl restart proxmoxmanager-helper
sleep 2
systemctl is-active -q proxmoxmanager-helper || { journalctl -u proxmoxmanager-helper -n 20 --no-pager; exit 1; }

text finished "$HOST_IP:$PORT" "$APP_IP" "$CONF/token"
