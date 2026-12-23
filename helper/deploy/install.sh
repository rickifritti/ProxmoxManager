#!/bin/sh
# Installs or updates the helper on ONE Proxmox host. Run as root on that host.
# Usage: sh install.sh <IP of this host> <IP of the app container> <VMID of the app container>
set -eu

[ $# -eq 3 ] || { echo "Aufruf: sh install.sh <IP dieses Hosts> <IP der App> <VMID der App>" >&2; exit 1; }
HOST_IP=$1 APP_IP=$2 OWN_VMID=$3
PORT=8010
HERE=$(cd "$(dirname "$0")" && pwd)
CONF=/etc/proxmoxmanager-helper

is_ip() { printf '%s' "$1" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$'; }
stop() { echo "Abbruch: $1" >&2; exit 1; }

is_ip "$HOST_IP" || stop "$HOST_IP ist keine IPv4-Adresse"
is_ip "$APP_IP" || stop "$APP_IP ist keine IPv4-Adresse"
printf '%s' "$OWN_VMID" | grep -Eq '^([1-9][0-9]{2,8}|keine)$' || stop "$OWN_VMID ist keine VMID"
[ "$(id -u)" = 0 ] || stop "Bitte als root ausführen"
[ -x /usr/sbin/pct ] || stop "Das ist kein Proxmox-Host"
[ -x /usr/sbin/nft ] || stop "nftables fehlt: apt install nftables"
ip -o addr show | grep -qF " $HOST_IP/" || stop "$HOST_IP gehört nicht zu diesem Host"
[ -f "$HERE/proxmoxmanager-helper" ] || stop "Die Datei proxmoxmanager-helper fehlt neben diesem Skript"

# The firewall rule of a running helper drops this request, so it is only sent without one, and never waits long.
if ! systemctl is-active -q proxmoxmanager-helper && curl -s -o /dev/null --connect-timeout 3 --max-time 5 "http://$HOST_IP:$PORT"; then
	stop "Port $PORT ist schon belegt"
fi

if systemctl is-active -q proxmoxmanager-helper && grep -qs '"state":"running"' /var/lib/proxmoxmanager-helper/*.json; then
	stop "Gerade läuft ein Update. Warte, bis es fertig ist."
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

echo "Der Helfer läuft auf $HOST_IP:$PORT und ist nur für $APP_IP erreichbar."
echo "Der Token liegt in $CONF/token. Alle Hosts brauchen denselben."
