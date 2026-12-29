#!/bin/sh
# "proxmoxmanager-tidy", in German also "proxmoxmanager-aufraeumen": turns off what Debian starts in this
# container and the app does not need. Says first what it would change, and leaves alone what someone has set up.
# For a new container that has never started, on the Proxmox host: tidy.sh --new <root of the container> <owner of its files>
set -eu
MAIL='postfix.service postfix-resolvconf.path'
CRON=cron.service
TIMERS='apt-listchanges.timer man-db.timer e2scrub_all.timer e2scrub_reap.service'
ROOT='' OWNER=0
if [ "${1:-}" = --new ]; then ROOT=$2 OWNER=$3; fi
SYSCTL=$ROOT/etc/sysctl.d/90-proxmoxmanager.conf
JOURNAL=$ROOT/etc/systemd/journald.conf.d/proxmoxmanager.conf
CONSOLE=$ROOT/etc/profile.d/proxmoxmanager-timeout.sh
HTTP='http://(deb|security)\.debian\.org'

own() { chown -h "$OWNER:$OWNER" "$@"; }
sources() { # the files that still name Debian without encryption
	[ -s "$ROOT/etc/ssl/certs/ca-certificates.crt" ] || return 0
	for file in "$ROOT/etc/apt/sources.list" "$ROOT"/etc/apt/sources.list.d/*.list "$ROOT"/etc/apt/sources.list.d/*.sources; do
		if [ -f "$file" ] && grep -Eq "^[^#]*$HTTP" "$file"; then printf '%s\n' "$file"; fi
	done
}
network() { # Nobody in the network may send data through this container, or tell it to send its own another way.
	mkdir -p "$ROOT/etc/sysctl.d"
	{
		# First, because it changes others. A container takes this one over from its host.
		printf 'net.ipv4.ip_forward = 0\nnet.ipv4.conf.default.forwarding = 0\n'
		for key in accept_redirects secure_redirects send_redirects accept_source_route; do printf 'net.ipv4.conf.*.%s = 0\n' "$key"; done
		for key in accept_redirects accept_source_route; do printf 'net.ipv6.conf.*.%s = 0\n' "$key"; done
		# The settings of systemd leave this one out of the star.
		echo 'net.ipv4.conf.all.accept_source_route = 0'
	} > "$SYSCTL"
	own "$SYSCTL"
}
journal() { # Enough for months of sign-ins, but it never fills the disk.
	mkdir -p "$ROOT/etc/systemd/journald.conf.d"
	printf '[Journal]\nStorage=persistent\nSystemMaxUse=200M\n' > "$JOURNAL"
	own "$ROOT/etc/systemd/journald.conf.d" "$JOURNAL"
}
console() { # The console in Proxmox stays signed in as root, even after its window is closed.
	mkdir -p "$ROOT/etc/profile.d"
	printf '# Signs out after 15 minutes without input. To turn it off, empty this file.\nTMOUT=900\nexport TMOUT\n' > "$CONSOLE"
	own "$CONSOLE"
}

if [ -n "$ROOT" ]; then
	presets=$ROOT/etc/systemd/system-preset
	mkdir -p "$presets"
	for unit in $MAIL $CRON $TIMERS; do
		rm -f "$ROOT"/etc/systemd/system/*.wants/"$unit"
		# Otherwise systemd turns it on again at the first start.
		printf 'disable %s\n' "$unit" >> "$presets/00-proxmoxmanager.preset"
	done
	own "$presets" "$presets/00-proxmoxmanager.preset"
	network
	journal
	console
	sources | while read -r file; do
		sed -E -i.old "s#$HTTP#https://\1.debian.org#" "$file"
		rm "$file.old"
		own "$file"
	done
	exit 0
fi

# shellcheck source=deploy/container/texts.sh
. /opt/proxmoxmanager/current/container/texts.sh
[ "$(id -u)" = 0 ] || { text not_root >&2; exit 1; }

on() { # which of these units are turned on or running
	for unit in "$@"; do
		if systemctl -q is-enabled "$unit" 2> /dev/null || systemctl -q is-active "$unit" 2> /dev/null; then printf '%s ' "$unit"; fi
	done
}
own_jobs() { # Has someone set up jobs for cron?
	[ -z "$(ls -A /var/spool/cron/crontabs 2> /dev/null)" ] || return 0
	# The file is never the original: Proxmox picks other minutes for each new container. So look for lines that Debian does not have.
	! grep -Ev '^[[:space:]]*(#|$)|^[A-Z]+=|^[0-9]+[[:space:]].*run-parts --report /etc/cron\.[a-z]+(; \})?$' /etc/crontab 2> /dev/null | grep -q . || return 0
	for file in /etc/cron.d/* /etc/cron.hourly/* /etc/cron.daily/* /etc/cron.weekly/* /etc/cron.monthly/*; do
		[ ! -e "$file" ] || dpkg -S "$file" > /dev/null 2>&1 || return 0
	done
	return 1
}
own_mail() { # Does someone send or receive mail with it?
	[ -n "$(postconf -h relayhost 2> /dev/null)" ] || [ "$(postconf -h inet_interfaces 2> /dev/null)" != loopback-only ]
}

# shellcheck disable=SC2086 # lists of units
mail=$(on $MAIL) cron=$(on $CRON) timers=$(on $TIMERS)
kept=''
if [ -n "$mail" ] && own_mail; then mail='' kept="$kept postfix"; fi
if [ -n "$cron" ] && own_jobs; then cron='' kept="$kept cron"; fi
units="$mail$cron$timers"
http=$(sources)
redirects='' size='' timeout=''
[ -f "$SYSCTL" ] || redirects=1
[ -f "$JOURNAL" ] || size=1
[ -f "$CONSOLE" ] || timeout=1

[ -z "$kept" ] || text tidy_kept "${kept# }"
[ -z "$(on ssh.service ssh.socket)" ] || text tidy_ssh
if [ -z "$units$http$redirects$size$timeout" ]; then text tidy_nothing; exit 0; fi
text tidy_plan
[ -z "$mail" ] || text tidy_mail
[ -z "$cron" ] || text tidy_cron
[ -z "$timers" ] || text tidy_timers "${timers% }"
[ -z "$http" ] || text tidy_sources
[ -z "$redirects" ] || text tidy_network
[ -z "$size" ] || text tidy_journal
[ -z "$timeout" ] || text tidy_console
printf '%s' "$(text tidy_ask)"
read -r answer || answer=''
case "$answer" in
[jJyY]*) ;;
*) echo; text tidy_no; exit 0 ;;
esac

if [ -n "$units" ]; then
	# shellcheck disable=SC2086 # a list of units
	systemctl -q disable --now $units
fi
if [ -n "$redirects" ]; then network; /usr/lib/systemd/systemd-sysctl "$SYSCTL" || true; fi
if [ -n "$size" ]; then journal; systemctl restart systemd-journald; fi
if [ -n "$timeout" ]; then console; fi
if [ -n "$http" ]; then
	printf '%s\n' "$http" | while read -r file; do sed -E -i.proxmoxmanager-old "s#$HTTP#https://\1.debian.org#" "$file"; done
	if apt-get -qq -o APT::Update::Error-Mode=any update > /dev/null 2>&1; then
		printf '%s\n' "$http" | while read -r file; do rm "$file.proxmoxmanager-old"; done
	else
		printf '%s\n' "$http" | while read -r file; do mv "$file.proxmoxmanager-old" "$file"; done
		text tidy_sources_failed
	fi
fi
text tidy_done
# shellcheck disable=SC2086 # a list of units
[ -z "$units" ] || text tidy_back "${units% }"
