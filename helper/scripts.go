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
(. /etc/os-release && printf '@os=%s\n' "$ID") 2>/dev/null
# Older containers keep the version of their app here until its next update.
for f in /opt/*_version.txt; do
[ -f "$f" ] || continue
n=${f##*/}
printf '%s=%s\n' "$(printf '%s' "${n%_version.txt}" | tr -d ' ' | tr '[:upper:]' '[:lower:]')" "$(head -n1 "$f")"
done
for f in /root/.[a-zA-Z0-9]*; do
[ -f "$f" ] && [ "$(wc -c < "$f")" -le 64 ] || continue
printf '%s=' "${f##*/.}"; head -n1 "$f"; echo
done
# These apps have no version file in /root.
found() { [ -n "$2" ] && printf '%s=%s\n' "$1" "$2"; }
package() { [ -f "$2" ] && found "$1" "$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' "$2" | head -n1)"; }
for n in n8n 9router camera.ui cross-seed matterbridge node-red omniroute t3; do
package "$n" "/usr/lib/node_modules/$n/package.json" || package "$n" "/usr/local/lib/node_modules/$n/package.json"
done
package open-webui /opt/open-webui/package.json
package matter-server /opt/matter-server/node_modules/matter-server/package.json
package meshcentral /opt/meshcentral/node_modules/meshcentral/package.json
package nocobase /opt/nocobase/node_modules/@nocobase/app/package.json
package factorio /opt/factorio/data/base/info.json
python() { for d in $2/$3-*.dist-info; do [ -d "$d" ] && v=${d##*/$3-} && found "$1" "${v%.dist-info}"; done; }
python open-webui '/root/.local/share/uv/tools/open-webui/lib/python3*/site-packages' open_webui
python changedetection '/opt/changedetection/.venv/lib/python3*/site-packages' 'changedetection[._]io'
python esphome '/opt/esphome/.venv/lib/python3*/site-packages' esphome
python octoprint '/opt/octoprint/lib/python3*/site-packages' '[Oo]cto[Pp]rint'
python prometheus-pve-exporter '/opt/prometheus-pve-exporter/.venv/lib/python3*/site-packages' prometheus_pve_exporter
python pyload '/opt/pyload/.venv/lib/python3*/site-packages' pyload_ng
for n in deluge motioneye unmanic; do python $n '/usr/local/lib/python3*/dist-packages' $n; done
line() { [ -f "$2" ] && found "$1" "$(sed -n "$3" "$2" | head -n1)"; }
line adguard /opt/AdGuardHome/CHANGELOG.md 's/^## \[v\([0-9.]*\)\] - [0-9-]*[[:space:]]*$/\1/p'
line wordpress /var/www/html/wordpress/wp-includes/version.php "s/^.wp_version = '\([^']*\)'.*/\1/p"
line pihole /etc/pihole/versions 's/^CORE_VERSION=//p'
line pihole-web /etc/pihole/versions 's/^WEB_VERSION=//p'
line pihole-ftl /etc/pihole/versions 's/^FTL_VERSION=//p'
line homeassistant /var/lib/docker/volumes/hass_config/_data/.HA_VERSION p ||
line homeassistant /var/lib/containers/storage/volumes/hass_config/_data/.HA_VERSION p
for f in /opt/tomcat-*/RELEASE-NOTES; do line apache-tomcat "$f" 's/.*Apache Tomcat Version \([0-9.]*\).*/\1/p'; done
line fileflows /opt/fileflows/Server/FileFlows.Server.deps.json 's/.*"FileFlows[.]Server\/\([0-9.]*\)".*/\1/p' ||
line fileflows /opt/fileflows/Agent/FileFlows.Agent.deps.json 's/.*"FileFlows[.]Agent\/\([0-9.]*\)".*/\1/p'
v=$(readlink /opt/kasm/current 2>/dev/null) && found kasm "$(basename "$v")"
v=$(readlink /omd/sites/monitoring/version 2>/dev/null) && v=$(basename "$v") && found checkmk "${v%.*}"
v=$(dpkg-query -W -f='${Version}' openproject 2>/dev/null) && printf 'openproject=%s\n' "${v%%-*}"
dpkg-query -W -f='@package=${Package}=${Version}=${db:Status-Status}\n' ` + appPackages + ` 2>/dev/null | sed -n 's/=installed$//p'
exit 0`

	// appPackages are the apps that come as a package of the system. The app has the same
	// list in known-scripts.ts, and a test compares them.
	appPackages = `apt-cacher-ng aria2 audiobookshelf cassandra chirpstack clamav clickhouse-server cloudflared cloudpanel cockpit couchdb ddclient deconz defguard docker-ce docker.io elasticsearch evcc fah-client fhem gitlab-ce gitlab-ee globaleaks grafana graylog-server haproxy homebridge hyperhdr hyperion infisical-core influxdb influxdb2 influxdb3-core inventree itsm-ng jellyfin-server jenkins jitsi-meet kiwix-tools lldap loki mariadb-server matrix-synapse-py3 mattermost minarca-server mongodb-org-server mosquitto mssql-server mysql-community-server neo4j netbird nextdns nomad notifiarr ntfy ntopng nzbget onlyoffice-documentserver openhab openmediavault openziti-controller orb ot-recorder passbolt-ce-server pdns-server plexmediaserver podman postgresql-14 postgresql-15 postgresql-16 postgresql-17 postgresql-18 postgresql-19 proxmox-backup-server proxmox-datacenter-manager proxmox-mailgateway proxmox-mailgateway-container rabbitmq-server redis-server resilio-sync sftpgo smokeping squid step-ca syncthing telegraf teleport transmission-daemon tvheadend twingate-connector unbound urbackup-server valkey-server wazuh-manager weewx xwiki-common yunohost zabbix-server-mysql zabbix-server-pgsql zammad zerotier-one ziti-edge-tunnel`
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
	// OS is the system of the container, for example "debian" or "alpine".
	OS string `json:"os,omitempty"`
	// Packages holds the versions of packages that are apps.
	Packages map[string]string `json:"packages"`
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
	// Some apps write more around their number, for example release-5.3.2_v2.1.3 or @papra/app@26.8.0.
	namedVersion = regexp.MustCompile(`^(@?[A-Za-z]{1,20}([._/-][A-Za-z]{1,20}){0,3}[._/@-])?v?\d{1,8}([._-][0-9A-Za-z]{1,16}){1,8}$`)
	// The start of a commit, for apps without versions
	commitValue = regexp.MustCompile(`^[0-9a-f]{7}$`)
	systemID    = regexp.MustCompile(`^[a-z]{1,20}$`)
	// Only a v right before a number belongs to it, not the one of "version/1.2".
	leadingV = regexp.MustCompile(`^v(\d)`)
)

func parseInspection(output string) Inspection {
	script, versions, _ := strings.Cut(output, "\n"+versionMarker+"\n")
	result := Inspection{
		Retired:  strings.Contains(script, "git.community-scripts.org"),
		Versions: map[string]string{},
		Packages: map[string]string{},
	}
	for _, pattern := range scriptNames {
		if match := pattern.FindStringSubmatch(script); match != nil {
			result.Script = match[1]
			break
		}
	}
	for line := range strings.Lines(versions) {
		name, value, _ := strings.Cut(strings.TrimSpace(line), "=")
		switch name {
		case "@os":
			if systemID.MatchString(value) {
				result.OS = value
			}
			continue
		case "@package":
			if name, number, _ := strings.Cut(value, "="); len(result.Packages) < maxVersions && packageName.MatchString(name) && packageVersion.MatchString(number) {
				result.Packages[name] = number
			}
			continue
		}
		// Other small files may hold anything, so only what looks like a version gets through.
		if len(result.Versions) < maxVersions && versionName.MatchString(name) && isVersion(value) {
			result.Versions[name] = leadingV.ReplaceAllString(value, "$1")
		}
	}
	return result
}

func isVersion(value string) bool {
	return versionValue.MatchString(value) || namedVersion.MatchString(value) || commitValue.MatchString(value)
}
