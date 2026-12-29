/**
 * What the Update Agent does and with which commands, for the info button.
 * The words are in i18n under agent.rights. A test compares the commands with helper/*.go.
 */
export const agentDoes = {
	apps: ['pct exec <VMID> -- /usr/bin/update'],
	system: ['pct exec <VMID> -- apt-get upgrade'],
	restart: ['pct reboot <VMID>'],
	snapshot: ['pct snapshot <VMID> vor-update-…'],
	backup: ['vzdump <VMID> --remove 0'],
	rollback: ['pct rollback <VMID> vor-update-…'],
	cleanup: ['pct delsnapshot <VMID> vor-update-…']
} as const;

export const agentReads = {
	waiting: ['pct exec <VMID> -- apt-get -s upgrade'],
	versions: ['pct exec <VMID> -- head /usr/bin/update'],
	crashed: ['pct exec <VMID> -- systemctl list-units'],
	host: ['apt-get update', 'apt-get -s dist-upgrade', 'apt-cache show', 'dpkg-query -W'],
	log: ['pct exec <VMID> -- journalctl -n 200'],
	containers: ['pct list', 'pct config <VMID>', 'pct status <VMID>', 'pct listsnapshot <VMID>'],
	storage: ['lvs', 'pvesm status'],
	backups: ['pvesm list <Storage> --content backup']
} as const;

/** The privileges in Proxmox that the app can make use of */
export const usedPrivileges = ['VM.Audit', 'Sys.Audit', 'Datastore.Audit', 'VM.PowerMgmt', 'SDN.Audit'] as const;
export type UsedPrivilege = (typeof usedPrivileges)[number];

/** Splits what the API key may do into what the app uses and what it does not need. */
export function sortPrivileges(granted: string[]): { used: UsedPrivilege[]; more: string[] } {
	return {
		used: usedPrivileges.filter((name) => granted.includes(name)),
		more: granted.filter((name) => !(usedPrivileges as readonly string[]).includes(name))
	};
}
