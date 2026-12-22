#!/bin/sh
# Installs or updates the helper on ONE Proxmox host. Run as root on that host.
# Usage: sh install.sh <IP of this host> <IP of the app container> <VMID of the app container>
set -eu

[ $# -eq 3 ] || { echo "Aufruf: sh install.sh <IP dieses Hosts> <IP der App> <VMID der App>" >&2; exit 1; }
HOST_IP=$1 APP_IP=$2 OWN_VMID=$3
PORT=8010
HERE=$(cd "$(dirname "$0")" && pwd)
CONF=/etc/heimnetz-helper

is_ip() { printf '%s' "$1" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$'; }
stop() { echo "Abbruch: $1" >&2; exit 1; }

is_ip "$HOST_IP" || stop "$HOST_IP ist keine IPv4-Adresse"
is_ip "$APP_IP" || stop "$APP_IP ist keine IPv4-Adresse"
printf '%s' "$OWN_VMID" | grep -Eq '^([1-9][0-9]{2,8}|keine)$' || stop "$OWN_VMID ist keine VMID"
[ "$(id -u)" = 0 ] || stop "Bitte als root ausführen"
[ -x /usr/sbin/pct ] || stop "Das ist kein Proxmox-Host"
[ -x /usr/sbin/nft ] || stop "nftables fehlt: apt install nftables"
ip -o addr show | grep -qF " $HOST_IP/" || stop "$HOST_IP gehört nicht zu diesem Host"
[ -f "$HERE/heimnetz-helper" ] || stop "Die Datei heimnetz-helper fehlt neben diesem Skript"

if curl -s -o /dev/null "http://$HOST_IP:$PORT" && ! systemctl is-active -q heimnetz-helper; then
	stop "Port $PORT ist schon belegt"
fi

if systemctl is-active -q heimnetz-helper && grep -qs '"state":"running"' /var/lib/heimnetz-helper/*.json; then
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

install -m 755 "$HERE/heimnetz-helper" /usr/local/sbin/heimnetz-helper.new
mv /usr/local/sbin/heimnetz-helper.new /usr/local/sbin/heimnetz-helper
install -m 644 "$HERE/heimnetz-helper.service" /etc/systemd/system/heimnetz-helper.service
systemctl daemon-reload
systemctl enable heimnetz-helper
systemctl restart heimnetz-helper
sleep 2
systemctl is-active -q heimnetz-helper || { journalctl -u heimnetz-helper -n 20 --no-pager; exit 1; }

echo "Der Helfer läuft auf $HOST_IP:$PORT und ist nur für $APP_IP erreichbar."
echo "Der Token liegt in $CONF/token. Alle Hosts brauchen denselben."
