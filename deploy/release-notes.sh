#!/bin/sh
# Prints the section of one version from CHANGELOG.md. Fails if there is none.
set -eu
version=${1:?Aufruf: release-notes.sh v1.2.3}
notes=$(awk -v title="## $version" '
	$0 == title { found = 1; next }
	/^## / { found = 0 }
	found' "$(dirname "$0")/../CHANGELOG.md")
if [ -z "$notes" ]; then
	echo "In CHANGELOG.md fehlt ein Abschnitt für $version" >&2
	exit 1
fi
printf '%s\n' "$notes"
