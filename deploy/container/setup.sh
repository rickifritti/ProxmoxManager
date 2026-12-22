#!/bin/sh
# Runs at every start and once a week: creates the user, the certificate and the
# first login. Whatever is already there and still fits stays as it is.
# shellcheck disable=SC1111 # German quotes
set -eu
APP=${APP:-/opt/proxmoxmanager/current}
CONF=${CONF:-/etc/proxmoxmanager}
DATA=${DATA:-/var/lib/proxmoxmanager}
CERTS=$CONF/certs
RENEW_SECONDS=5184000 # 60 days

address() {
	found=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n1)
	[ -n "$found" ] || found=$(ip -4 -o addr show scope global | sed -n 's/.* inet \([0-9.]*\)\/.*/\1/p' | head -n1)
	printf '%s' "$found"
}

IP=$(address)
tries=0
while [ -z "$IP" ] && [ "$tries" -lt 30 ]; do
	tries=$((tries + 1))
	sleep 2
	IP=$(address)
done
[ -n "$IP" ] || { echo "Keine IPv4-Adresse. Prüfe das Netzwerk des Containers in Proxmox." >&2; exit 1; }

id proxmoxmanager > /dev/null 2>&1 || adduser --system --group --no-create-home --home "$DATA" proxmoxmanager
install -d -m 750 -g proxmoxmanager "$CONF" "$CERTS"
chgrp proxmoxmanager "$CONF/pve-root-ca.pem"
chmod 640 "$CONF/pve-root-ca.pem"
# systemd reads this one as root and hands it to the app.
chmod 600 "$CONF/env"

action=start
if [ "$(cat "$CERTS/ip" 2>/dev/null || true)" != "$IP" ] ||
	! openssl x509 -in "$CERTS/app.crt" -noout -checkend "$RENEW_SECONDS" > /dev/null 2>&1; then
	echo "Zertifikat für $IP wird erstellt"
	sh "$APP/scripts/make-cert.sh" "$IP" "$CERTS" > /dev/null
	chgrp proxmoxmanager "$CERTS/app.key" "$CERTS/app.crt" "$CERTS/ca.crt"
	chmod 640 "$CERTS/app.key" "$CERTS/app.crt" "$CERTS/ca.crt"
	printf '%s' "$IP" > "$CERTS/ip"
	action=restart
fi

if [ -f "$CONF/first-login" ]; then
	install -d -m 700 -o proxmoxmanager -g proxmoxmanager "$DATA"
	password=$(cat "$CONF/first-login")
	(
		cd "$APP"
		printf 'admin\n%s\n%s\n' "$password" "$password" |
			runuser -u proxmoxmanager -- env "DATA_DIR=$DATA" node/bin/node scripts/set-password.ts > /dev/null
	)
	rm "$CONF/first-login"
	echo "Login „admin“ ist angelegt"
fi

# The app waits for the end of this script, so do not wait for the app.
systemctl --no-block "$action" proxmoxmanager.service
echo "ProxmoxManager: https://$IP"
