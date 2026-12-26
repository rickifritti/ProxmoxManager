# shellcheck shell=sh
# Shown when someone opens the console of the container.
if [ -t 1 ] && [ "$(id -u)" = 0 ]; then
	# In a shell of its own, so nothing of it stays behind
	(
		# shellcheck source=deploy/container/texts.sh
		. /opt/proxmoxmanager/current/container/texts.sh
		version=$(cat /opt/proxmoxmanager/current/VERSION 2> /dev/null)
		echo
		if [ -r /etc/proxmoxmanager/certs/ip ]; then text running "$version" "$(cat /etc/proxmoxmanager/certs/ip)"
		else text no_address "$version"; fi
		text commands
		echo
	)
fi
