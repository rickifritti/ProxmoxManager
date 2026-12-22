#!/bin/bash
# Creates a container for ProxmoxManager on this Proxmox host and leaves it switched off.
# Asks for the number of the container and for a password for root inside it.
#   bash -c "$(curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/install.sh)"
# Options, after "--": [link to the project on GitHub] [--vmid N] [--storage NAME] [--bridge NAME]
# The quotes in German texts are meant to be there, and $ in single quotes belongs to Perl.
# shellcheck disable=SC1111,SC2016
set -euo pipefail

PVE_DIR=${PVE_DIR:-/etc/pve}
REPO=rickifritti/ProxmoxManager
ROLE=ProxmoxManager
PVE_USER=proxmoxmanager@pve
ASSET=proxmoxmanager-linux-amd64.tar.gz
VMID='' STORAGE='' BRIDGE=vmbr0
WORK='' CREATED='' MOUNTED='' TOKEN='' ROOT_HASH=''

say() { printf '%s\n' "$*"; }
stop() { say "Abbruch: $*" >&2; exit 1; }

read_options() {
	while [ $# -gt 0 ]; do
		case "$1" in
		--vmid) VMID=${2:-}; shift ;;
		--storage) STORAGE=${2:-}; shift ;;
		--bridge) BRIDGE=${2:-}; shift ;;
		https://github.com/*) REPO=${1#https://github.com/}; REPO=${REPO%/}; REPO=${REPO%.git} ;;
		*) stop "Unbekannte Angabe: $1" ;;
		esac
		shift
	done
	[[ $REPO =~ ^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$ ]] || stop "Der GitHub-Link muss so aussehen: https://github.com/name/projekt"
	[[ -z $VMID || $VMID =~ ^[1-9][0-9]{2,8}$ ]] || stop "Die VMID muss eine Zahl ab 100 sein"
	[[ -z $STORAGE || $STORAGE =~ ^[A-Za-z][A-Za-z0-9._-]*$ ]] || stop "Ungültiger Speicher"
	[[ $BRIDGE =~ ^[A-Za-z][A-Za-z0-9._-]*$ ]] || stop "Ungültige Bridge"
}

# Undoes only what this run has made itself.
clean_up() {
	local code=$?
	trap - EXIT
	if [ "$code" -ne 0 ] && [ -n "$CREATED" ]; then
		say "Es hat nicht geklappt. Der angefangene Container $VMID wird wieder entfernt." >&2
		[ -z "$MOUNTED" ] || pct unmount "$VMID" || true
		pct destroy "$VMID" || true
	fi
	if [ "$code" -ne 0 ] && [ -n "$TOKEN" ]; then
		pveum user token remove "$PVE_USER" "$TOKEN" > /dev/null || true
	fi
	[ -z "$WORK" ] || rm -rf "$WORK"
	exit "$code"
}

# Answers come from the keyboard, so nothing secret is in a command line or in the history.
no_keyboard() { say ""; stop "Die Installation fragt nach einem Passwort. Bitte direkt in der Shell des Hosts starten"; }

# Free in the whole cluster, not only on this host
is_free() { pvesh get /cluster/nextid --vmid "$1" > /dev/null 2>&1; }

ask_vmid() {
	local next answer
	if [ -n "$VMID" ]; then
		is_free "$VMID" || stop "Die Nummer $VMID ist in Proxmox schon vergeben oder nicht erlaubt"
		return
	fi
	next=$(pvesh get /cluster/nextid | tr -d '"')
	[[ $next =~ ^[1-9][0-9]{2,8}$ ]] || stop "Proxmox hat keine freie Nummer genannt"
	while true; do
		printf 'Nummer des Containers, Enter nimmt die nächste freie [%s]: ' "$next"
		read -r answer || no_keyboard
		VMID=${answer:-$next}
		if ! [[ $VMID =~ ^[1-9][0-9]{2,8}$ ]]; then say "Das muss eine Zahl ab 100 sein."
		elif ! is_free "$VMID"; then say "Die Nummer $VMID ist schon vergeben oder nicht erlaubt."
		else return 0; fi
	done
}

# Only the hash is kept, the same way Linux does it.
ask_password() {
	local first second
	say "Der Container bekommt ein Passwort für den Nutzer root. Du brauchst es für seine Konsole."
	while true; do
		printf 'Root-Passwort (mindestens 8 Zeichen, bleibt unsichtbar): '
		IFS= read -rs first || no_keyboard
		say ""
		if [ "${#first}" -lt 8 ] || [ "${#first}" -gt 128 ]; then say "Es muss 8 bis 128 Zeichen lang sein."; continue; fi
		printf 'Noch einmal: '
		IFS= read -rs second || no_keyboard
		say ""
		[ "$first" != "$second" ] || break
		say "Die beiden Eingaben sind verschieden."
	done
	ROOT_HASH=$(printf '%s\n' "$first" | openssl passwd -6 -stdin)
	[[ $ROOT_HASH == '$6$'* ]] || stop "Das Passwort ließ sich nicht verschlüsseln"
}

# Writes into the existing file, which keeps its owner and its rights.
set_root_password() { # root of the container
	local file=$1/etc/shadow line found='' result=''
	[ -f "$file" ] && [ ! -L "$file" ] || stop "Im Container fehlt die Datei für Passwörter"
	while IFS= read -r line; do
		if [[ $line == root:* ]]; then
			line="root:$ROOT_HASH:$(($(date +%s) / 86400)):0:99999:7:::"
			found=1
		fi
		result+=$line$'\n'
	done < "$file"
	[ -n "$found" ] || stop "Im Container gibt es keinen Nutzer root"
	printf '%s' "$result" > "$file"
}

# The storage with the most free space. Local thin storage goes first.
choose_storage() {
	pvesm status --content rootdir | awk '
		NR > 1 && $3 == "active" {
			local = ($2 == "lvmthin" || $2 == "zfspool")
			if (local > best || (local == best && $6 + 0 > free)) { best = local; free = $6 + 0; name = $1 }
		}
		BEGIN { best = -1 } END { print name }'
}

template() {
	local store name
	store=$(pvesm status --content vztmpl | awk 'NR > 1 && $3 == "active" { if ($1 == "local") l = 1; if (!f) f = $1 } END { print l ? "local" : f }')
	[ -n "$store" ] || stop "Es gibt keinen Speicher für Container-Vorlagen"
	pveam update > /dev/null || say "Die Liste der Vorlagen ließ sich nicht erneuern, die vorhandene wird benutzt." >&2
	name=$(pveam available --section system | awk '$2 ~ /^debian-13-standard_.*_amd64/ { print $2 }' | sort -V | tail -n1)
	[ -n "$name" ] || stop "Die Vorlage für Debian 13 wurde nicht gefunden"
	if ! pveam list "$store" | awk '{ print $1 }' | grep -qxF "$store:vztmpl/$name"; then
		say "Debian-Vorlage herunterladen …" >&2
		pveam download "$store" "$name" >&2
	fi
	printf '%s:vztmpl/%s' "$store" "$name"
}

json() { perl -MJSON::PP -e 'local $/; my $d = decode_json(<STDIN>); '"$1"; }

# Read rights plus switching guests on and off, see docs/installation.md
make_token() {
	if ! pveum role list --output-format json | json 'exit !grep { $_->{roleid} eq q('"$ROLE"') } @$d'; then
		pveum role add "$ROLE" --privs "VM.Audit Sys.Audit Datastore.Audit VM.PowerMgmt"
	fi
	if ! pveum user list --output-format json | json 'exit !grep { $_->{userid} eq q('"$PVE_USER"') } @$d'; then
		pveum user add "$PVE_USER" --comment "ProxmoxManager-App"
	fi
	local name=app-$VMID
	# Left over from an earlier container with this VMID, so nothing uses it any more
	if pveum user token list "$PVE_USER" --output-format json | json 'exit !grep { $_->{tokenid} eq q('"$name"') } @$d'; then
		pveum user token remove "$PVE_USER" "$name" > /dev/null
	fi
	SECRET=$(pveum user token add "$PVE_USER" "$name" --privsep 1 --output-format json | json 'print $d->{value}')
	TOKEN=$name
	[[ $SECRET =~ ^[0-9a-f-]{36}$ ]] || stop "Proxmox hat keinen API-Token geliefert"
	# A token may only do what both the user and the token are allowed to do.
	pveum acl modify / --users "$PVE_USER" --roles "$ROLE"
	pveum acl modify / --tokens "$PVE_USER!$name" --roles "$ROLE"
}

main() {
	read_options "$@"
	[ "$(id -u)" = 0 ] || stop "Bitte als root auf dem Proxmox-Host ausführen"
	command -v pct > /dev/null || stop "Das ist kein Proxmox-Host"
	[ -f "$PVE_DIR/pve-root-ca.pem" ] || stop "Die CA des Clusters fehlt: $PVE_DIR/pve-root-ca.pem"
	# Proxmox creates folders with this mask, and the container must be able to enter them.
	umask 022
	ask_vmid
	ask_password
	trap clean_up EXIT
	WORK=$(mktemp -d)

	say "ProxmoxManager von github.com/$REPO holen …"
	local file url=https://github.com/$REPO/releases/latest/download
	for file in "$ASSET" "$ASSET.sha256"; do
		curl -fsSL -o "$WORK/$file" "$url/$file" ||
			stop "Das Release lässt sich nicht laden. Ist das Projekt öffentlich und gibt es ein Release?"
	done
	(cd "$WORK" && sha256sum -c "$ASSET.sha256" > /dev/null) || stop "Die Prüfsumme des Pakets stimmt nicht"

	[ -n "$STORAGE" ] || STORAGE=$(choose_storage)
	[ -n "$STORAGE" ] || stop "Es gibt keinen Speicher für Container"
	local image nodes root owner version login
	image=$(template)
	# This host first. If it fails, the app asks the next one.
	nodes=$(pvesh get /cluster/status --output-format json |
		json 'print join ",", map { "https://$_->{ip}:8006" } sort { ($b->{local} // 0) <=> ($a->{local} // 0) } grep { $_->{type} eq "node" && $_->{ip} } @$d')
	[ -n "$nodes" ] || stop "Die Adressen der Proxmox-Hosts sind unbekannt"

	say "Container $VMID auf $STORAGE anlegen …"
	pct create "$VMID" "$image" --hostname proxmoxmanager --ostype debian --unprivileged 1 --features nesting=1 \
		--cores 1 --memory 1024 --swap 512 --rootfs "$STORAGE:8" --onboot 1 --start 0 \
		--net0 "name=eth0,bridge=$BRIDGE,ip=dhcp,firewall=1" --tags proxmoxmanager \
		--description "ProxmoxManager, https://github.com/$REPO" > /dev/null
	CREATED=1

	say "Zugang zur Proxmox-API anlegen (nur lesen und Dienste schalten) …"
	make_token

	say "App in den ausgeschalteten Container legen …"
	root=$(pct mount "$VMID" | sed -n "s/^mounted CT [0-9]* in '\(.*\)'\$/\1/p")
	MOUNTED=1
	[ -n "$root" ] && [ -d "$root/etc/systemd/system" ] || stop "Das Dateisystem des Containers ist nicht erreichbar"
	# root inside an unprivileged container is another user on the host.
	owner=$(stat -c %u "$root/etc")
	mkdir "$WORK/app"
	tar -xzf "$WORK/$ASSET" -C "$WORK/app" --strip-components=1 --no-same-owner
	version=$(cat "$WORK/app/VERSION")
	[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "Das Paket hat keine gültige Version"
	mkdir -p "$root/opt/proxmoxmanager/releases"
	mv "$WORK/app" "$root/opt/proxmoxmanager/releases/$version"
	ln -s "releases/$version" "$root/opt/proxmoxmanager/current"
	chmod -R u=rwX,go=rX "$root/opt/proxmoxmanager"

	# From here on there are secrets, so only root may read the files.
	umask 077
	mkdir -p "$root/etc/proxmoxmanager"
	cp "$PVE_DIR/pve-root-ca.pem" "$root/etc/proxmoxmanager/pve-root-ca.pem"
	printf '%s\n' "$REPO" > "$root/etc/proxmoxmanager/repo"
	login=$(openssl rand -hex 10)
	printf '%s' "$login" > "$root/etc/proxmoxmanager/first-login"
	cat > "$root/etc/proxmoxmanager/env" <<-EOF
		PVE_URLS=$nodes
		PVE_TOKEN_ID=$PVE_USER!$TOKEN
		PVE_TOKEN_SECRET=$SECRET
		OWN_VMID=$VMID
		PVE_CA_FILE=/etc/proxmoxmanager/pve-root-ca.pem
		TLS_CERT_FILE=/etc/proxmoxmanager/certs/app.crt
		TLS_KEY_FILE=/etc/proxmoxmanager/certs/app.key
		APP_CA_FILE=/etc/proxmoxmanager/certs/ca.crt
		DATA_DIR=/var/lib/proxmoxmanager
		PORT=443
		# Für Updates anderer Container, siehe docs/update-helfer.md
		# HELPERS=
		# HELPER_TOKEN=
	EOF
	umask 022
	set_root_password "$root"
	# SSH is off by default, because nothing here needs it. The preset keeps
	# systemd from turning it on again at the first start.
	local ssh="$root/etc/ssh/sshd_config.d" units="$root/etc/systemd/system" presets="$root/etc/systemd/system-preset"
	rm -f "$units/multi-user.target.wants/ssh.service" "$units/sockets.target.wants/ssh.socket"
	mkdir -p "$ssh" "$presets"
	printf 'disable ssh.service\ndisable ssh.socket\n' > "$presets/00-proxmoxmanager.preset"
	# If someone turns it on later, root still only gets in with a key.
	say "PermitRootLogin prohibit-password" > "$ssh/proxmoxmanager.conf"
	chown -hR "$owner:$owner" "$root/opt/proxmoxmanager" "$root/etc/proxmoxmanager" "$ssh" "$presets/00-proxmoxmanager.preset"
	sh "$root/opt/proxmoxmanager/current/container/apply.sh" "$root" "$owner"
	pct unmount "$VMID" > /dev/null
	MOUNTED=''

	cat <<-EOF

		Fertig. Container $VMID (proxmoxmanager) mit Version $version ist angelegt und AUSGESCHALTET.

		So geht es weiter:
		  1. In Proxmox unter $VMID > Netzwerk > net0 IP, Gateway und VLAN einstellen.
		     Am besten eine feste IP. Der Container muss die Hosts auf Port 8006 erreichen.
		  2. Container starten. Nach etwa einer Minute läuft die App.
		  3. Im Browser https://<IP des Containers> öffnen. Die IP steht auch in der Konsole,
		     sobald du dich dort anmeldest.

		Login in der App:
		  Name:      admin
		  Passwort:  $login
		  Das Passwort steht nur hier. Ändern: in der Konsole „proxmoxmanager-passwort“ eingeben.

		Login in der Konsole des Containers:
		  Name:      root
		  Passwort:  das von dir gewählte

		Neue Version holen: in der Konsole „update“ eingeben.
	EOF
	if compgen -G "$PVE_DIR/nodes/*/pveproxy-ssl.pem" > /dev/null; then
		say ""
		say "Achtung: Ein Host nutzt ein eigenes Zertifikat für die Weboberfläche. Siehe docs/installation.md, „Eigenes Zertifikat“."
	fi
}

main "$@"
