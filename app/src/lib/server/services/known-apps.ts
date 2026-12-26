import type { IconName } from '../../icon-names.ts';
import { isLogoName, type LogoName } from '../../service-marks.ts';

/** Friendly names and icons for common apps, matched against the start of the guest name. Some also have a logo of that name. */
const known: [prefix: string, title: string, icon: IconName][] = [
	['adguard', 'AdGuard Home', 'shield'],
	['pihole', 'Pi-hole', 'shield'],
	['nginxproxymanager', 'Nginx Proxy Manager', 'network'],
	['traefik', 'Traefik', 'network'],
	['caddy', 'Caddy', 'network'],
	['wireguard', 'WireGuard', 'network'],
	['vaultwarden', 'Vaultwarden', 'key'],
	['jellyfin', 'Jellyfin', 'film'],
	['plex', 'Plex', 'film'],
	['navidrome', 'Navidrome', 'music'],
	['immich', 'Immich', 'image'],
	['paperlessngx', 'Paperless', 'file'],
	['nextcloud', 'Nextcloud', 'cloud'],
	['grafana', 'Grafana', 'chart'],
	['prometheus', 'Prometheus', 'activity'],
	['uptimekuma', 'Uptime Kuma', 'activity'],
	['mealie', 'Mealie', 'utensils'],
	['openmediavault', 'OpenMediaVault', 'drive'],
	['truenas', 'TrueNAS', 'drive'],
	['forgejo', 'Forgejo', 'code'],
	['gitea', 'Gitea', 'code'],
	['gitlab', 'GitLab', 'code'],
	['postgresql', 'PostgreSQL', 'database'],
	['mariadb', 'MariaDB', 'database'],
	['redis', 'Redis', 'database'],
	['influxdb', 'InfluxDB', 'database'],
	['freshrss', 'FreshRSS', 'rss'],
	['frigate', 'Frigate', 'camera'],
	['audiobookshelf', 'Audiobookshelf', 'book'],
	['calibre', 'Calibre', 'book'],
	['qbittorrent', 'qBittorrent', 'download'],
	['sabnzbd', 'SABnzbd', 'download'],
	['ollama', 'Ollama', 'bot'],
	['openwebui', 'Open WebUI', 'bot'],
	['windows', 'Windows', 'monitor'],
	['test', 'Test', 'flask']
];

export function guessApp(name: string, type: 'lxc' | 'qemu'): { title: string; icon: IconName; logo: LogoName | null } {
	const plain = name.toLowerCase().replace(/[^a-z0-9]/g, '');
	const hit = known.find(([prefix]) => plain.startsWith(prefix));
	// The title is only replaced on an exact match: "immich-test" must stay recognisable.
	const exact = hit && plain === hit[0];
	return { title: exact ? hit[1] : name, icon: hit?.[2] ?? (type === 'lxc' ? 'box' : 'monitor'), logo: hit && isLogoName(hit[0]) ? hit[0] : null };
}
