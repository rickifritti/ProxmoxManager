package main

import (
	"regexp"
	"strings"
)

// The scripts that run inside a container. They are fixed: nothing from a
// request, a file or a container is ever inserted into them.
const (
	// TERM and PHS_SILENT are set here, because `pct exec` may stop passing on the
	// environment. `clear` fails without a terminal, so it is replaced by nothing.
	// `timeout` ends the update inside the container, where the host cannot reach it.
	//
	// The folder for it is new each time and belongs to root. A fixed name in /tmp could
	// be taken by any user of the container, who would then decide what runs here.
	// Without the folder the update goes on, and PATH stays as it is.
	updateScript = `d=$(mktemp -d) && trap 'rm -rf "$d"' EXIT && trap 'exit 143' HUP INT TERM &&
chmod 755 "$d" && printf '#!/bin/sh\n:\n' > "$d/clear" && chmod 755 "$d/clear" && PATH=$d:$PATH
touch /run/proxmoxmanager-start
export PATH TERM=dumb PHS_SILENT=1
timeout -k 30 3600 /usr/bin/update`

	// The engine of the community scripts notes there what went wrong.
	reasonScript = `f=$(find /root /tmp -maxdepth 1 -name '*.errinfo' -newer /run/proxmoxmanager-start 2>/dev/null | head -n1)
[ -n "$f" ] || exit 0
m=$(sed -n 's/^MESSAGE=//p' "$f" | head -n1)
[ -n "$m" ] || m=$(sed -n 's/^COMMAND=//p' "$f" | head -n1)
printf '%s' "$m" | head -c 300`

	// An update can outlive the helper: if that is stopped, only the connection into the
	// container ends for sure. This also finds an update that somebody started by hand.
	updatingScript = `for f in /proc/[0-9]*/cmdline; do
tr '\0' '\n' < "$f" 2>/dev/null | grep -qx /usr/bin/update && { echo yes; exit 0; }
done
echo no`

	rebootScript = `[ -e /var/run/reboot-required ] && echo yes || echo no`

	addressScript = `ip -o addr show`

	// A service that crashes again and again is never "failed" but waits for its next start.
	// rc-status ends with 1 if nothing has crashed. Without either of them nobody knows.
	crashedScript = `if command -v systemctl >/dev/null 2>&1; then
systemctl list-units --type=service --state=failed,auto-restart --plain --no-legend --no-pager
elif command -v rc-status >/dev/null 2>&1; then rc-status --crashed || [ $? = 1 ]
else exit 3; fi`

	// Alpine has no journal and writes to a file instead.
	logScript = `if command -v journalctl >/dev/null 2>&1; then
timeout 20 journalctl -q -n 200 --no-pager --no-hostname -o short-iso
elif [ -f /var/log/messages ]; then tail -n 200 /var/log/messages
else echo 'Kein Journal und kein /var/log/messages' >&2; exit 3; fi`

	versionMarker = "@@proxmoxmanager-versions@@"
	inspectScript = `[ -f /usr/bin/update ] || exit 3
head -c 65536 /usr/bin/update
printf '\n%s\n' '` + versionMarker + `'
for f in /root/.[a-zA-Z0-9]*; do
[ -f "$f" ] && [ "$(wc -c < "$f")" -le 64 ] || continue
printf '%s=' "${f##*/.}"; head -n1 "$f"; echo
done
# These apps have no version file in /root.
package() { [ -f "$2" ] && printf '%s=%s\n' "$1" "$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' "$2" | head -n1)"; }
package n8n /usr/lib/node_modules/n8n/package.json || package n8n /usr/local/lib/node_modules/n8n/package.json
package open-webui /opt/open-webui/package.json
for d in /root/.local/share/uv/tools/open-webui/lib/python3*/site-packages/open_webui-*.dist-info; do
[ -d "$d" ] && v=${d##*/open_webui-} && printf 'open-webui=%s\n' "${v%.dist-info}"
done
[ -f /opt/Apache-Tika_version.txt ] && printf 'apache-tika=%s\n' "$(head -n1 /opt/Apache-Tika_version.txt)"
v=$(dpkg-query -W -f='${Version}' openproject 2>/dev/null) && printf 'openproject=%s\n' "${v%%-*}"
exit 0`
)

// Inspection is what a container tells about its update command.
type Inspection struct {
	// Script is the name of the community script, for example "mealie". It may be empty.
	Script string `json:"script"`
	// Retired is set if the command still points to a server that was switched off.
	// It would then report success without doing anything.
	Retired bool `json:"retired"`
	// Versions holds the version files in /root, for example {"mealie": "2.1.0"},
	// and the versions of a few apps that keep theirs elsewhere.
	Versions map[string]string `json:"versions"`
}

// maxVersions is more than any container has. The app refuses an answer that is too long.
const maxVersions = 100

var (
	scriptNames = []*regexp.Regexp{
		regexp.MustCompile(`(?m)^\s*export\s+UPDATE_SCRIPT_NAME=["']?([a-zA-Z0-9._-]+)`),
		regexp.MustCompile(`(?m)^\s*export\s+SCRIPT_SLUG=["']?([a-zA-Z0-9._-]+)`),
		regexp.MustCompile(`/ct/([a-zA-Z0-9._-]+)\.sh`),
	}
	versionName  = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9._-]{0,60}$`)
	versionValue = regexp.MustCompile(`^[a-z]{0,2}\d{1,8}([._+-][0-9A-Za-z]{1,16}){0,6}$`)
)

func parseInspection(output string) Inspection {
	script, versions, _ := strings.Cut(output, "\n"+versionMarker+"\n")
	result := Inspection{
		Retired:  strings.Contains(script, "git.community-scripts.org"),
		Versions: map[string]string{},
	}
	for _, pattern := range scriptNames {
		if match := pattern.FindStringSubmatch(script); match != nil {
			result.Script = match[1]
			break
		}
	}
	for line := range strings.Lines(versions) {
		name, value, _ := strings.Cut(strings.TrimSpace(line), "=")
		// Other small files may hold anything, so only real version numbers get through.
		if len(result.Versions) < maxVersions && versionName.MatchString(name) && versionValue.MatchString(value) {
			result.Versions[name] = strings.TrimPrefix(value, "v")
		}
	}
	return result
}
