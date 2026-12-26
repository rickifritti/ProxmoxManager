import type { IconName } from './icon-names.ts';

/**
 * Apps with a logo in assets/logos.svg, and the colour of each. The shapes are from simpleicons.org (CC0),
 * the logos themselves belong to their projects. Black ones follow the colour of the text.
 */
export const logoColors = {
	proxmoxmanager: 'var(--accent)',
	adguard: '#68bc71', pihole: '#96060c', nginxproxymanager: '#f15833', traefik: '#24a1c1', caddy: '#1f88c0',
	wireguard: '#88171a', vaultwarden: 'var(--ink)', jellyfin: '#00a4dc', plex: '#ebaf00', immich: '#4250af',
	paperlessngx: '#17541f', nextcloud: '#0082c9', grafana: '#f46800', prometheus: '#e6522c', uptimekuma: '#5cdd8b',
	mealie: '#e58325', openmediavault: '#5dacdf', truenas: '#0095d5', forgejo: '#fb923c', gitea: '#609926',
	gitlab: '#fc6d26', postgresql: '#4169e1', mariadb: '#003545', redis: '#ff4438', influxdb: '#22adf6',
	freshrss: '#0062be', frigate: 'var(--ink)', audiobookshelf: '#82612c', calibre: '#45b29d', qbittorrent: '#2f67ba',
	ollama: 'var(--ink)'
} as const;

export type LogoName = keyof typeof logoColors;

export const isLogoName = (value: string): value is LogoName => value in logoColors;

/** Hue of each icon. Red, orange, yellow and green say how something is doing, so none of them is used. null: grey */
export const iconHues: Record<IconName, number | null> = {
	box: null, monitor: null, home: 250, film: 295, music: 340, image: 320, book: 275,
	file: 250, folder: 250, cloud: 225, database: 215, drive: 215, shield: 275,
	key: 295, globe: 225, network: 250, chart: 250, activity: 200, code: 275,
	utensils: 340, rss: 320, mail: 225, chat: 200, camera: 320, printer: null,
	download: 225, game: 295, bot: 200, flask: 320, calendar: 275
};
