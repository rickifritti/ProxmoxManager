#!/bin/sh
# "proxmoxmanager-agent": tells the app about the Update Agent of one Proxmox host, or gives it the new token of that host.
# Usage: proxmoxmanager-agent <name of the host> <IP of the host>
set -eu
# shellcheck source=deploy/container/texts.sh
. /opt/proxmoxmanager/current/container/texts.sh
ENV=/etc/proxmoxmanager/env
[ "$(id -u)" = 0 ] || { text not_root >&2; exit 1; }
NAME=${1:-} IP=${2:-}
if ! printf '%s' "$NAME" | grep -Eqx '[A-Za-z0-9-]+' || ! printf '%s' "$IP" | grep -Eqx '[0-9]{1,3}(\.[0-9]{1,3}){3}'; then
	text agent_usage >&2
	exit 1
fi

printf 'Token: '
read -r token || true
token=$(printf '%s' "$token" | tr -d '[:space:]')
# Checked first, because the app does not start with a wrong one.
printf '%s' "$token" | grep -Eqx '[0-9a-f]{64}' || { text wrong_token >&2; exit 1; }

others() { # name of the setting: its entries for all other hosts, one per line
	sed -n "s/^$1=//p" "$ENV" | tail -n 1 | tr -d "\"' " | tr ',' '\n' | grep -v -e "^$NAME=" -e '^$' || true
}
hosts=$({ others HELPERS; echo "$NAME=https://$IP:8010"; } | paste -sd, -)
tokens=$({ others HELPER_TOKENS; echo "$NAME=$token"; } | paste -sd, -)

# Up to v1.2.1 all hosts shared the token in HELPER_TOKEN. It goes as soon as nobody needs it.
old='HELPERS|HELPER_TOKENS|HELPER_TOKEN'
for host in $(printf '%s' "$hosts" | tr ',' ' '); do
	case ",$tokens" in
	*",${host%%=*}="*) ;;
	*) old='HELPERS|HELPER_TOKENS' ;;
	esac
done

# The copy keeps owner and rights.
cp -p "$ENV" "$ENV.new"
{
	grep -Ev "^[#[:space:]]*($old)=" "$ENV" || true
	printf 'HELPERS=%s\nHELPER_TOKENS=%s\n' "$hosts" "$tokens"
} > "$ENV.new"
mv "$ENV.new" "$ENV"
systemctl restart proxmoxmanager
text agent_done "$NAME"
