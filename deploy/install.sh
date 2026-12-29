#!/bin/bash
# Creates a container for ProxmoxManager on this Proxmox host and leaves it switched off.
# Asks for the language, the number of the container and a password for root inside it.
#   bash -c "$(curl -fsSL https://github.com/rickifritti/ProxmoxManager/releases/latest/download/install.sh)"
# Options, after "--": [link to the project on GitHub] [--lang en|de] [--vmid N] [--storage NAME] [--bridge NAME]
# The curly quotes in the texts are meant to be there, and $ in single quotes belongs to Perl.
# shellcheck disable=SC1111,SC2016
set -euo pipefail

PVE_DIR=${PVE_DIR:-/etc/pve}
REPO=rickifritti/ProxmoxManager
ROLE=ProxmoxManager
PVE_USER=proxmoxmanager@pve
ASSET=proxmoxmanager-linux-amd64.tar.gz
VMID='' STORAGE='' BRIDGE=vmbr0
WORK='' CREATED='' MOUNTED='' TOKEN='' ROOT_HASH=''
# To add a language: enter it here and copy the function text_en. The container needs it too, see deploy/container.
LANGUAGES=(en:English de:Deutsch)
UI='' CHOSEN=''

say() { printf '%s\n' "$*"; }
text_en() { # which text, values
	case "$1" in
	abort) say "Stopped: $2" ;;
	bad_option) say "Unknown option: $2" ;;
	bad_link) say "The GitHub link has to look like this: https://github.com/name/project" ;;
	bad_vmid) say "The VMID has to be a number from 100 up" ;;
	bad_storage) say "Invalid storage" ;;
	bad_bridge) say "Invalid bridge" ;;
	bad_language) say "This language does not exist: $2" ;;
	failed) say "The installation failed. The unfinished container $2 is being removed again." ;;
	no_keyboard) say "The installation asks for a password. Please start it directly in the shell of the host" ;;
	taken) say "The number $2 is already taken or not allowed." ;;
	no_next) say "Proxmox did not name a free number" ;;
	ask_vmid) say "Number of the container, Enter takes the next free one [$2]: " ;;
	not_a_number) say "This has to be a number from 100 up." ;;
	why_password) say "The container gets a password for the user root. You need it for its console." ;;
	ask_password) say "Root password (at least 8 characters, stays invisible): " ;;
	password_length) say "It has to be 8 to 128 characters long." ;;
	ask_again) say "Once more: " ;;
	different) say "The two entries are different." ;;
	not_encrypted) say "The password could not be encrypted" ;;
	no_shadow) say "The file for passwords is missing in the container" ;;
	no_root_user) say "There is no user root in the container" ;;
	no_template_storage) say "There is no storage for container templates" ;;
	old_templates) say "The list of templates could not be refreshed, so the existing one is used." ;;
	no_template) say "The template for Debian 13 was not found" ;;
	load_template) say "Downloading the Debian template …" ;;
	no_token) say "Proxmox did not return an API token" ;;
	not_root) say "Please run this as root on the Proxmox host" ;;
	no_proxmox) say "This is not a Proxmox host" ;;
	no_ca) say "The CA of the cluster is missing: $2" ;;
	load_app) say "Getting ProxmoxManager from github.com/$2 …" ;;
	no_release) say "The release cannot be loaded. Is the project public, and does it have a release?" ;;
	bad_checksum) say "The checksum of the package is wrong" ;;
	no_storage) say "There is no storage for containers" ;;
	no_hosts) say "The addresses of the Proxmox hosts are unknown" ;;
	create) say "Creating container $2 on $3 …" ;;
	access) say "Setting up access to the Proxmox API (only to read and to switch services) …" ;;
	put_app) say "Putting the app into the container, which is still off …" ;;
	no_files) say "The file system of the container cannot be reached" ;;
	bad_version) say "The package has no valid version" ;;
	for_updates) say "For updates of other containers, see docs/update-agent.md" ;;
	finished) cat <<-EOF

		Done. Container $2 (proxmoxmanager) with version $3 has been created and is SWITCHED OFF.

		What to do next:
		  1. In Proxmox, set IP, gateway and VLAN under $2 > Network > net0.
		     A fixed IP is best. The container has to reach the hosts on port 8006.
		  2. Start the container. The app runs after about a minute.
		  3. Open https://<IP of the container> in the browser. The console shows the IP too,
		     as soon as you log in there.

		Login in the app:
		  Name:      admin
		  Password:  $4
		  The password is only shown here. To change it, enter “proxmoxmanager-password” in the console.

		Login in the console of the container:
		  Name:      root
		  Password:  the one you chose

		To get a new version, enter “update” in the console.
	EOF
	;;
	own_certificate) say "Note: One host uses its own certificate for the web interface. See “Eigenes Zertifikat” in docs/installation.md." ;;
	esac
}
text_de() {
	case "$1" in
	abort) say "Abbruch: $2" ;;
	bad_option) say "Unbekannte Angabe: $2" ;;
	bad_link) say "Der GitHub-Link muss so aussehen: https://github.com/name/projekt" ;;
	bad_vmid) say "Die VMID muss eine Zahl ab 100 sein" ;;
	bad_storage) say "Ungültiger Speicher" ;;
	bad_bridge) say "Ungültige Bridge" ;;
	bad_language) say "Diese Sprache gibt es nicht: $2" ;;
	failed) say "Die Installation ist fehlgeschlagen. Der angefangene Container $2 wird wieder entfernt." ;;
	no_keyboard) say "Die Installation fragt nach einem Passwort. Bitte direkt in der Shell des Hosts starten" ;;
	taken) say "Die Nummer $2 ist schon vergeben oder nicht erlaubt." ;;
	no_next) say "Proxmox hat keine freie Nummer genannt" ;;
	ask_vmid) say "Nummer des Containers, Enter nimmt die nächste freie [$2]: " ;;
	not_a_number) say "Das muss eine Zahl ab 100 sein." ;;
	why_password) say "Der Container bekommt ein Passwort für den Nutzer root. Du brauchst es für seine Konsole." ;;
	ask_password) say "Root-Passwort (mindestens 8 Zeichen, bleibt unsichtbar): " ;;
	password_length) say "Es muss 8 bis 128 Zeichen lang sein." ;;
	ask_again) say "Noch einmal: " ;;
	different) say "Die beiden Eingaben sind verschieden." ;;
	not_encrypted) say "Das Passwort ließ sich nicht verschlüsseln" ;;
	no_shadow) say "Im Container fehlt die Datei für Passwörter" ;;
	no_root_user) say "Im Container gibt es keinen Nutzer root" ;;
	no_template_storage) say "Es gibt keinen Speicher für Container-Vorlagen" ;;
	old_templates) say "Die Liste der Vorlagen ließ sich nicht erneuern, die vorhandene wird benutzt." ;;
	no_template) say "Die Vorlage für Debian 13 wurde nicht gefunden" ;;
	load_template) say "Debian-Vorlage herunterladen …" ;;
	no_token) say "Proxmox hat keinen API-Token geliefert" ;;
	not_root) say "Bitte als root auf dem Proxmox-Host ausführen" ;;
	no_proxmox) say "Das ist kein Proxmox-Host" ;;
	no_ca) say "Die CA des Clusters fehlt: $2" ;;
	load_app) say "ProxmoxManager von github.com/$2 holen …" ;;
	no_release) say "Das Release lässt sich nicht laden. Ist das Projekt öffentlich und gibt es ein Release?" ;;
	bad_checksum) say "Die Prüfsumme des Pakets stimmt nicht" ;;
	no_storage) say "Es gibt keinen Speicher für Container" ;;
	no_hosts) say "Die Adressen der Proxmox-Hosts sind unbekannt" ;;
	create) say "Container $2 auf $3 anlegen …" ;;
	access) say "Zugang zur Proxmox-API anlegen (nur lesen und Dienste schalten) …" ;;
	put_app) say "App in den ausgeschalteten Container legen …" ;;
	no_files) say "Das Dateisystem des Containers ist nicht erreichbar" ;;
	bad_version) say "Das Paket hat keine gültige Version" ;;
	for_updates) say "Für Updates anderer Container, siehe docs/update-agent.md" ;;
	finished) cat <<-EOF

		Fertig. Container $2 (proxmoxmanager) mit Version $3 ist angelegt und AUSGESCHALTET.

		So geht es weiter:
		  1. In Proxmox unter $2 > Netzwerk > net0 IP, Gateway und VLAN einstellen.
		     Am besten eine feste IP. Der Container muss die Hosts auf Port 8006 erreichen.
		  2. Container starten. Nach etwa einer Minute läuft die App.
		  3. Im Browser https://<IP des Containers> öffnen. Die IP steht auch in der Konsole,
		     sobald du dich dort anmeldest.

		Login in der App:
		  Name:      admin
		  Passwort:  $4
		  Das Passwort steht nur hier. Ändern: in der Konsole „proxmoxmanager-passwort“ eingeben.

		Login in der Konsole des Containers:
		  Name:      root
		  Passwort:  das von dir gewählte

		Neue Version holen: in der Konsole „update“ eingeben.
	EOF
	;;
	own_certificate) say "Achtung: Ein Host nutzt ein eigenes Zertifikat für die Weboberfläche. Siehe docs/installation.md, „Eigenes Zertifikat“." ;;
	esac
}
text() { "text_$UI" "$@"; }
stop() { text abort "$(text "$@")" >&2; exit 1; }

is_language() { [[ $1 =~ ^[a-z]+$ && " ${LANGUAGES[*]%%:*} " == *" $1 "* ]]; }
# What the shell is set to, otherwise English
guess_language() {
	local shell=${LC_ALL:-${LANG:-}}
	shell=${shell%%[_.]*}
	UI=en
	if is_language "$shell"; then UI=$shell; fi
}
ask_language() {
	local i answer
	[ -z "$CHOSEN" ] || return 0
	say "Language:"
	for i in "${!LANGUAGES[@]}"; do
		say "  $((i + 1))  ${LANGUAGES[i]#*:}"
		[ "${LANGUAGES[i]%%:*}" != "$UI" ] || CHOSEN=$((i + 1))
	done
	while true; do
		printf '[%s]: ' "$CHOSEN"
		read -r answer || no_keyboard
		answer=${answer:-$CHOSEN}
		if [[ $answer =~ ^[1-9]$ ]] && [ "$answer" -le "${#LANGUAGES[@]}" ]; then break; fi
	done
	UI=${LANGUAGES[answer - 1]%%:*}
}

read_options() {
	while [ $# -gt 0 ]; do
		case "$1" in
		--lang) is_language "${2:-}" || stop bad_language "${2:-}"; UI=$2 CHOSEN=1; shift ;;
		--vmid) VMID=${2:-}; shift ;;
		--storage) STORAGE=${2:-}; shift ;;
		--bridge) BRIDGE=${2:-}; shift ;;
		https://github.com/*) REPO=${1#https://github.com/}; REPO=${REPO%/}; REPO=${REPO%.git} ;;
		*) stop bad_option "$1" ;;
		esac
		shift
	done
	[[ $REPO =~ ^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$ ]] || stop bad_link
	[[ -z $VMID || $VMID =~ ^[1-9][0-9]{2,8}$ ]] || stop bad_vmid
	[[ -z $STORAGE || $STORAGE =~ ^[A-Za-z][A-Za-z0-9._-]*$ ]] || stop bad_storage
	[[ $BRIDGE =~ ^[A-Za-z][A-Za-z0-9._-]*$ ]] || stop bad_bridge
}

# Undoes only what this run has made itself.
clean_up() {
	local code=$?
	trap - EXIT
	if [ "$code" -ne 0 ] && [ -n "$CREATED" ]; then
		text failed "$VMID" >&2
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
no_keyboard() { say ""; stop no_keyboard; }

# Free in the whole cluster, not only on this host
is_free() { pvesh get /cluster/nextid --vmid "$1" > /dev/null 2>&1; }

ask_vmid() {
	local next answer
	if [ -n "$VMID" ]; then
		is_free "$VMID" || stop taken "$VMID"
		return
	fi
	next=$(pvesh get /cluster/nextid | tr -d '"')
	[[ $next =~ ^[1-9][0-9]{2,8}$ ]] || stop no_next
	while true; do
		printf '%s' "$(text ask_vmid "$next")"
		read -r answer || no_keyboard
		VMID=${answer:-$next}
		if ! [[ $VMID =~ ^[1-9][0-9]{2,8}$ ]]; then text not_a_number
		elif ! is_free "$VMID"; then text taken "$VMID"
		else return 0; fi
	done
}

# Only the hash is kept, the same way Linux does it.
ask_password() {
	local first second
	text why_password
	while true; do
		printf '%s' "$(text ask_password)"
		IFS= read -rs first || no_keyboard
		say ""
		if [ "${#first}" -lt 8 ] || [ "${#first}" -gt 128 ]; then text password_length; continue; fi
		printf '%s' "$(text ask_again)"
		IFS= read -rs second || no_keyboard
		say ""
		[ "$first" != "$second" ] || break
		text different
	done
	ROOT_HASH=$(printf '%s\n' "$first" | openssl passwd -6 -stdin)
	[[ $ROOT_HASH == '$6$'* ]] || stop not_encrypted
}

# Writes into the existing file, which keeps its owner and its rights.
set_root_password() { # root of the container
	local file=$1/etc/shadow line found='' result=''
	[ -f "$file" ] && [ ! -L "$file" ] || stop no_shadow
	while IFS= read -r line; do
		if [[ $line == root:* ]]; then
			line="root:$ROOT_HASH:$(($(date +%s) / 86400)):0:99999:7:::"
			found=1
		fi
		result+=$line$'\n'
	done < "$file"
	[ -n "$found" ] || stop no_root_user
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
	[ -n "$store" ] || stop no_template_storage
	pveam update > /dev/null || text old_templates >&2
	name=$(pveam available --section system | awk '$2 ~ /^debian-13-standard_.*_amd64/ { print $2 }' | sort -V | tail -n1)
	[ -n "$name" ] || stop no_template
	if ! pveam list "$store" | awk -v wanted="$store:vztmpl/$name" '$1 == wanted { found = 1 } END { exit !found }'; then
		text load_template >&2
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
	[[ $SECRET =~ ^[0-9a-f-]{36}$ ]] || stop no_token
	# A token may only do what both the user and the token are allowed to do.
	pveum acl modify / --users "$PVE_USER" --roles "$ROLE"
	pveum acl modify / --tokens "$PVE_USER!$name" --roles "$ROLE"
}

main() {
	guess_language
	read_options "$@"
	[ "$(id -u)" = 0 ] || stop not_root
	command -v pct > /dev/null || stop no_proxmox
	[ -f "$PVE_DIR/pve-root-ca.pem" ] || stop no_ca "$PVE_DIR/pve-root-ca.pem"
	# Proxmox creates folders with this mask, and the container must be able to enter them.
	umask 022
	ask_language
	ask_vmid
	ask_password
	trap clean_up EXIT
	WORK=$(mktemp -d)

	text load_app "$REPO"
	local file url=https://github.com/$REPO/releases/latest/download
	for file in "$ASSET" "$ASSET.sha256"; do
		curl -fsSL -o "$WORK/$file" "$url/$file" ||
			stop no_release
	done
	(cd "$WORK" && sha256sum -c "$ASSET.sha256" > /dev/null) || stop bad_checksum

	[ -n "$STORAGE" ] || STORAGE=$(choose_storage)
	[ -n "$STORAGE" ] || stop no_storage
	local image nodes root owner version login
	image=$(template)
	# This host first. If it fails, the app asks the next one.
	nodes=$(pvesh get /cluster/status --output-format json |
		json 'print join ",", map { "https://$_->{ip}:8006" } sort { ($b->{local} // 0) <=> ($a->{local} // 0) } grep { $_->{type} eq "node" && $_->{ip} } @$d')
	[ -n "$nodes" ] || stop no_hosts

	text create "$VMID" "$STORAGE"
	pct create "$VMID" "$image" --hostname proxmoxmanager --ostype debian --unprivileged 1 --features nesting=1 \
		--tty 1 --cores 1 --memory 1024 --swap 512 --rootfs "$STORAGE:8" --onboot 1 --start 0 \
		--net0 "name=eth0,bridge=$BRIDGE,ip=dhcp,firewall=1" --tags proxmoxmanager \
		--description "ProxmoxManager, https://github.com/$REPO" > /dev/null
	CREATED=1

	text access
	make_token

	text put_app
	root=$(pct mount "$VMID" | sed -n "s/^mounted CT [0-9]* in '\(.*\)'\$/\1/p")
	MOUNTED=1
	[ -n "$root" ] && [ -d "$root/etc/systemd/system" ] || stop no_files
	# root inside an unprivileged container is another user on the host.
	owner=$(stat -c %u "$root/etc")
	mkdir "$WORK/app"
	tar -xzf "$WORK/$ASSET" -C "$WORK/app" --strip-components=1 --no-same-owner
	version=$(cat "$WORK/app/VERSION")
	[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop bad_version
	mkdir -p "$root/opt/proxmoxmanager/releases"
	mv "$WORK/app" "$root/opt/proxmoxmanager/releases/$version"
	ln -s "releases/$version" "$root/opt/proxmoxmanager/current"
	chmod -R u=rwX,go=rX "$root/opt/proxmoxmanager"

	# From here on there are secrets, so only root may read the files.
	umask 077
	mkdir -p "$root/etc/proxmoxmanager"
	cp "$PVE_DIR/pve-root-ca.pem" "$root/etc/proxmoxmanager/pve-root-ca.pem"
	printf '%s\n' "$REPO" > "$root/etc/proxmoxmanager/repo"
	# For the commands in the console of the container
	printf '%s\n' "$UI" > "$root/etc/proxmoxmanager/language"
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
		# $(text for_updates)
		# HELPERS=
		# HELPER_TOKENS=
	EOF
	umask 022
	set_root_password "$root"
	# SSH is off by default, because nothing here needs it. The preset keeps
	# systemd from turning it on again at the first start.
	local ssh="$root/etc/ssh/sshd_config.d" units="$root/etc/systemd/system" presets="$root/etc/systemd/system-preset"
	rm -f "$units/multi-user.target.wants/ssh.service" "$units/sockets.target.wants/ssh.socket"
	mkdir -p "$ssh" "$presets"
	printf 'disable ssh.service\ndisable ssh.socket\n' > "$presets/00-proxmoxmanager.preset"
	# If someone turns it on later, it still only lets in who has a key, and only to the console.
	printf 'PermitRootLogin prohibit-password\nPasswordAuthentication no\nDisableForwarding yes\n' > "$ssh/proxmoxmanager.conf"
	chown -hR "$owner:$owner" "$root/opt/proxmoxmanager" "$root/etc/proxmoxmanager" "$ssh" "$presets/00-proxmoxmanager.preset"
	sh "$root/opt/proxmoxmanager/current/container/apply.sh" "$root" "$owner"
	sh "$root/opt/proxmoxmanager/current/container/tidy.sh" --new "$root" "$owner"
	pct unmount "$VMID" > /dev/null
	MOUNTED=''

	text finished "$VMID" "$version" "$login"
	if compgen -G "$PVE_DIR/nodes/*/pveproxy-ssl.pem" > /dev/null; then
		say ""
		text own_certificate
	fi
}

main "$@"
