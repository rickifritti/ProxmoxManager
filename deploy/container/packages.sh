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
	timeout 60 apt-get -s --with-new-pkgs upgrade 2> /dev/null && echo COMPLETE=1
} > "$FILE.neu"
mv "$FILE.neu" "$FILE"
