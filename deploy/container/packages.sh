#!/bin/sh
# Looks which Debian packages wait in the container of the app, and writes that
# down for it. Installs nothing: that would restart things under the running app.
set -u
FILE=${FILE:-/run/proxmoxmanager-packages/result}
OS_RELEASE=${OS_RELEASE:-/etc/os-release}
export DEBIAN_FRONTEND=noninteractive LC_ALL=C
umask 022
# shellcheck source=/dev/null
. "$OS_RELEASE"
{
	# From before the look, so that packages installed meanwhile make it outdated.
	printf 'AT=%s\nID=%s\nVERSION=%s\n' "$(date +%s)" "$ID" "${VERSION_ID:-}"
	# Error-Mode=any: a source that does not answer is an error, not just a warning.
	timeout 120 apt-get -qq -o APT::Update::Error-Mode=any update > /dev/null 2>&1 || echo INCOMPLETE=1
	# -s only pretends.
	complete=
	updates=$(timeout 60 apt-get -s --with-new-pkgs upgrade 2> /dev/null) && complete=1
	printf '%s\n' "$updates"
	[ -z "$complete" ] || echo COMPLETE=1
	# Which source each package was built from: security notices name only that.
	echo '@@proxmoxmanager-sources@@'
	# shellcheck disable=SC2016 # dpkg-query fills these in, not the shell
	timeout 30 dpkg-query -W -f 'Installed: ${Package} ${Version} ${source:Package} ${source:Version}\n' 2> /dev/null
	# shellcheck disable=SC2046 # one argument for each package
	timeout 30 apt-cache show $(printf '%s\n' "$updates" | sed -n 's/^Inst \([a-z0-9][a-z0-9+.-]*\).*/\1/p') 2> /dev/null | grep -E '^(Package|Version|Source): '
} > "$FILE.neu"
mv "$FILE.neu" "$FILE"
