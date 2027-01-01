/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck A tool for the Mac, not part of the app
// Writes src/lib/assets/logos.svg and prints the colours for src/lib/service-marks.ts.
// The shapes come from the package simple-icons. Only this script needs it, so it is not a dependency:
// npm pack simple-icons, unpack it somewhere, then node scripts/make-logos.mjs <folder of the package>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = process.argv[2];
if (!source) throw new Error('Ordner des Pakets simple-icons fehlt');
const target = fileURLToPath(new URL('../src/lib/assets', import.meta.url));

/** The names in service-marks.ts. An entry [ours, theirs] where the collection calls it something else. */
const wanted = [
	'adguard', 'pihole', 'nginxproxymanager', ['traefik', 'traefikproxy'], 'caddy', 'wireguard', 'vaultwarden', 'jellyfin', 'plex', 'immich',
	'paperlessngx', 'nextcloud', 'grafana', 'prometheus', 'uptimekuma', 'mealie', 'openmediavault', 'truenas', 'forgejo', 'gitea', 'gitlab',
	'postgresql', 'mariadb', 'redis', 'influxdb', 'freshrss', 'frigate', 'audiobookshelf', ['calibre', 'calibreweb'], 'qbittorrent', 'ollama'
];
/** Logos that may only be used with these names, all under CC BY-SA 4.0. The collection does not know every licence. The README names them too. */
const makers = { forgejo: 'Caesar Schinas', jellyfin: 'The Jellyfin Project' };
/** Our own sign: the shield of the app icon */
const own =
	'<g fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.78C13.98 4.36 16.56 5.35 19.34 5.55L19.34 11.7C19.34 16.66 16.16 19.23 12 21.21C7.84 19.23 4.66 16.66 4.66 11.7L4.66 5.55C7.44 5.35 10.02 4.36 12 2.78Z"/><path d="M8.83 11.89L11.2 14.27L15.37 9.72"/></g>';

const slugOf = (title) => title.toLowerCase().replaceAll('+', 'plus').replaceAll('.', 'dot').replaceAll('&', 'and').normalize('NFD').replace(/[^a-z0-9]/g, '');
const known = new Map(JSON.parse(readFileSync(join(source, 'data/simple-icons.json'), 'utf8')).map((icon) => [icon.slug ?? slugOf(icon.title), icon]));
const symbol = (name, inside) => `<symbol id="${name}" viewBox="0 0 24 24">${inside}</symbol>`;

const logos = wanted.map((entry) => {
	const [name, slug] = Array.isArray(entry) ? entry : [entry, entry];
	const svg = readFileSync(join(source, 'icons', `${slug}.svg`), 'utf8');
	const [, shape] = /<path d="([MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]+)"\/>/.exec(svg) ?? [];
	// Nothing but one plain shape may get into the page.
	if (!shape || svg.split('<path').length !== 2 || !known.has(slug)) throw new Error(`${slug}: nicht wie erwartet`);
	const license = known.get(slug).license?.type;
	if (license && !makers[name]) throw new Error(`${slug}: ${license}, der Name dazu fehlt in "makers"`);
	return { name, shape, color: `#${known.get(slug).hex.toLowerCase()}` };
});
const credit = `The logos belong to their projects and only show which app a service is. Shapes: simpleicons.org.
${Object.entries(makers).map(([name, maker]) => `${name}: ${maker}`).join(', ')}, CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0), in one colour and scaled.`;

mkdirSync(target, { recursive: true });
writeFileSync(
	join(target, 'logos.svg'),
	`<svg xmlns="http://www.w3.org/2000/svg">\n<!-- ${credit} -->\n${[symbol('proxmoxmanager', own), ...logos.map(({ name, shape }) => symbol(name, `<path d="${shape}"/>`))].join('\n')}\n</svg>\n`
);
console.log(logos.map(({ name, color }) => `${name}: '${color}'`).join(', '));
