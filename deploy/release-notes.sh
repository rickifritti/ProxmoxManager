#!/bin/sh
# Prints the section of one version from CHANGELOG.md. Fails if there is none,
# or if one of the languages of the app is missing in it. A beta without a section
# of its own gets the one of its final version.
set -eu
version=${1:?Aufruf: release-notes.sh v1.2.3}
root="$(dirname "$0")/.."
section() {
	awk -v title="## $1" '
		$0 == title { found = 1; next }
		/^## / { found = 0 }
		found' "$root/CHANGELOG.md"
}
notes=$(section "$version")
[ -n "$notes" ] || notes=$(section "${version%-beta.*}")
if [ -z "$notes" ]; then
	echo "In CHANGELOG.md fehlt ein Abschnitt für $version" >&2
	exit 1
fi
# The app shows only the part below the name of its language.
names=$(sed -n "s/^	name: '\(.*\)',\$/\1/p" "$root"/app/src/lib/i18n/*/index.ts)
if [ -z "$names" ]; then
	echo "In app/src/lib/i18n steht keine Sprache" >&2
	exit 1
fi
printf '%s\n' "$names" | while IFS= read -r name; do
	if ! printf '%s\n' "$notes" | grep -Fqx "### $name"; then
		echo "In CHANGELOG.md fehlt bei $version der Teil ### $name" >&2
		exit 1
	fi
done
printf '%s\n' "$notes"
