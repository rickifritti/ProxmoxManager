import { highestVersion, isEarly } from './script-versions.ts';

/** Where the version of an app comes from if its script does not ask a code host in the usual way */
export interface OtherSource {
	/** Name of the version the agent reports */
	app: string;
	/** Only if an app has several parts with their own versions */
	part?: string;
	/** Where the update command of the script gets its version from */
	url: (installed: string) => string;
	read: (body: string) => unknown;
	/** The project on GitHub, which publishes its security advisories there */
	repo?: string;
}

const json = (pick: (answer: any) => unknown) => (body: string): unknown => pick(JSON.parse(body)); // eslint-disable-line @typescript-eslint/no-explicit-any
const all = (pattern: RegExp) => (body: string): string[] => [...body.matchAll(pattern)].map((match) => match[1]!);
const highest = (pattern: RegExp) => (body: string): string | null => highestVersion(all(pattern)(body));
const first = (pattern: RegExp) => (body: string): string | undefined => all(pattern)(body)[0];

const npm = (name: string, app = name, repo?: string): OtherSource => ({
	app, repo, url: () => `https://registry.npmjs.org/${name.replace('/', '%2F')}/latest`, read: json((answer) => answer.version)
});
const pypi = (name: string, app = name, repo?: string): OtherSource => ({
	app, repo, url: () => `https://pypi.org/pypi/${name}/json`, read: json((answer) => answer.info?.version)
});
const gitHub = (repo: string, app: string, part?: string): OtherSource => ({
	app, repo, part, url: () => `https://api.github.com/repos/${repo}/releases/latest`, read: json((answer) => answer.tag_name)
});
/** Forgejo and Gitea answer like GitHub. */
const gitea = (host: string, repo: string, app: string): OtherSource => ({
	app, url: () => `https://${host}/api/v1/repos/${repo}/releases/latest`, read: json((answer) => answer.tag_name)
});
const gitLabTags = (repo: string, app: string, prefix: string, cut = ''): OtherSource => ({
	app,
	url: () => `https://gitlab.com/api/v4/projects/${encodeURIComponent(repo)}/repository/tags?search=${encodeURIComponent(`^${prefix}`)}&per_page=100`,
	read: json((answer) => highestVersion((answer as { name: string }[]).map(({ name }) => name.replace(cut, '')).filter((name) => !isEarly(name))))
});
const page = (app: string, url: string | ((installed: string) => string), read: OtherSource['read']): OtherSource => ({ app, url: typeof url === 'string' ? () => url : url, read });

const homeAssistant = [gitHub('home-assistant/core', 'homeassistant')];

/** By the name of the script */
export const otherSources = new Map<string, OtherSource[]>([
	['9router', [npm('9router')]],
	['camera-ui', [npm('camera.ui')]],
	['cross-seed', [npm('cross-seed')]],
	['matterbridge', [npm('matterbridge')]],
	['matterjs-server', [npm('matter-server')]],
	['meshcentral', [npm('meshcentral', 'meshcentral', 'Ylianst/MeshCentral')]],
	['n8n', [npm('n8n', 'n8n', 'n8n-io/n8n')]],
	['nocobase', [npm('@nocobase/app', 'nocobase', 'nocobase/nocobase')]],
	['node-red', [npm('node-red', 'node-red', 'node-red/node-red')]],
	['omniroute', [npm('omniroute')]],
	['t3code', [npm('t3')]],

	['apache-airflow', [pypi('apache-airflow', 'airflow', 'apache/airflow')]],
	['changedetection', [pypi('changedetection.io', 'changedetection', 'dgtlmoon/changedetection.io')]],
	['chroma', [pypi('chromadb', 'chroma', 'chroma-core/chroma')]],
	['deluge', [pypi('deluge')]],
	['esphome', [pypi('esphome', 'esphome', 'esphome/esphome')]],
	['motioneye', [pypi('motioneye', 'motioneye', 'motioneye-project/motioneye')]],
	['octoprint', [pypi('octoprint', 'octoprint', 'OctoPrint/OctoPrint')]],
	// Its script also checks GitHub, but only for the Ollama that may come with it.
	['openwebui', [pypi('open-webui', 'open-webui', 'open-webui/open-webui')]],
	['prometheus-pve-exporter', [pypi('prometheus-pve-exporter')]],
	['pyload', [pypi('pyload-ng', 'pyload', 'pyload/pyload')]],
	['unmanic', [pypi('unmanic')]],

	['homeassistant', homeAssistant],
	['podman-homeassistant', homeAssistant],
	// Each of them can be newer on its own, and the command updates all three.
	['pihole', [gitHub('pi-hole/pi-hole', 'pihole'), gitHub('pi-hole/web', 'pihole-web', 'Web'), gitHub('pi-hole/FTL', 'pihole-ftl', 'FTL')]],
	// Its script only asks about the page that comes with it.
	['meilisearch', [gitHub('meilisearch/meilisearch', 'meilisearch')]],
	['technitiumdns', [gitHub('TechnitiumSoftware/DnsServer', 'technitium')]],
	['forgejo-runner', [gitea('data.forgejo.org', 'forgejo/runner', 'forgejo-runner')]],
	['garage', [gitea('git.deuxfleurs.fr', 'Deuxfleurs/garage', 'garage')]],
	['gitea-runner', [gitea('gitea.com', 'gitea/runner', 'gitea-runner')]],
	['musicgrabber', [gitLabTags('g33kphr33k/musicgrabber', 'musicgrabber', 'v')]],
	['tinymediamanager', [gitLabTags('tinyMediaManager/tinyMediaManager', 'tinymediamanager', 'tinyMediaManager-5.', 'tinyMediaManager-')]],
	['apache-guacamole', [page('guacamole_client', 'https://api.github.com/repos/apache/guacamole-client/tags', json((answer) => (answer as { name: string }[]).find(({ name }) => !name.includes('-RC'))?.name))]],
	['checkmk', [page('checkmk', 'https://api.github.com/repos/Checkmk/checkmk/tags?per_page=100', json((answer) => highestVersion((answer as { name: string }[]).map(({ name }) => name.replace(/^v|\+.*$/g, '')).filter((name) => !/rc|b/.test(name)))))]],

	['apache-tika', [page('apache-tika', 'https://dlcdn.apache.org/tika/', highest(/href="(\d+\.\d+\.\d+)\/"/g))]],
	// An update stays in the same major version.
	['apache-tomcat', [page('apache-tomcat', (installed) => `https://dlcdn.apache.org/tomcat/tomcat-${parseInt(installed, 10)}/`, highest(/href="v(\d+\.\d+\.\d+(?:-M\d+)?)\/"/g))]],
	['bitfocus-companion', [page('bitfocus-companion', 'https://api.bitfocus.io/v1/product/companion/packages?limit=20', json((answer) => (answer.packages as { target: string; version: string }[]).find(({ target }) => target.startsWith('linux'))?.version))]],
	['emqx', [page('emqx', 'https://www.emqx.com/en/downloads/enterprise', highest(/\/en\/downloads\/enterprise\/v(\d+\.\d+\.\d+)/g))]],
	['factorio', [page('factorio', 'https://factorio.com/api/latest-releases', json((answer) => answer.stable?.headless))]],
	['fileflows', [page('fileflows', 'https://fileflows.com/auto-update/latest-version?platform=linux', (body) => body.trim())]],
	['kasm', [page('kasm', 'https://kasm.com/downloads', first(/kasm_release_(\d+\.\d+\.\d+)-latest\.tar\.gz/g))]],
	['languagetool', [page('languagetool', 'https://languagetool.org/download/', highest(/LanguageTool-(\d+\.\d+(?:\.\d+)?)\.zip/g))]],
	['lyrionmusicserver', [page('lyrion', 'https://lyrion.org/getting-started/', first(/lyrionmusicserver_([\d.]+)_amd64\.deb/g))]],
	['nxwitness', [page('nxwitness', 'https://updates.networkoptix.com/default/index.html', first(/<b>(\d+\.\d+\.\d+\.\d+)<\/b>/g))]],
	['pocketbase', [page('pocketbase', 'https://ganigeorgiev.com/api/collections/releases/records?filter=channel.repository.name%3D%22pocketbase%22%20%26%26%20channel.name%3D%22default%22&sort=-semver&skipTotal=1&perPage=1', json((answer) => answer.items?.[0]?.tag))]],
	['rocketchat', [page('rocketchat', 'https://releases.rocket.chat/latest/info', json((answer) => answer.tag))]],
	['teamspeak-server', [page('teamspeak-server', 'https://teamspeak.com/en/downloads/', first(/teamspeak3-server_linux_amd64-(\d+\.\d+\.\d+)/g))]],
	['odoo', [page('odoo', (installed) => `https://nightly.odoo.com/${parseInt(installed, 10)}.0/nightly/deb/`, highest(/odoo_(\d+\.\d+\.\d+)_all\.deb/g))]],
	// Every major version has its own package source, and an update never leaves it.
	['openproject', [{
		app: 'openproject',
		repo: 'opf/openproject',
		url: (installed) =>
			`https://packages.openproject.com/srv/deb/opf/openproject/stable/${parseInt(installed, 10)}/debian/dists/12/main/binary-amd64/Packages`,
		read: highest(/^Version: (\d+\.\d+\.\d+)-/gm)
	}]],

	// See ownUpdaters.
	['frigate', [{
		...page('frigate', 'https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/install/frigate-install.sh', first(/"blakeblackshear\/frigate" "tarball" "(v?\d[\w.-]*)"/g)),
		repo: 'blakeblackshear/frigate'
	}]],
	['adguard', [gitHub('AdguardTeam/AdGuardHome', 'adguard')]],
	['wordpress', [page('wordpress', 'https://api.wordpress.org/core/version-check/1.7/', json((answer) => answer.offers?.[0]?.version))]]
]);

/** Apps with a version in otherSources although their update command does nothing. Their script says whether it is still so. */
export const ownUpdaters = new Set(['adguard', 'frigate', 'wordpress']);

/** Apps whose main package is not called like their script. The agent has to know every name too, see scripts.go. */
const packages: Record<string, string[]> = {
	'apache-cassandra': ['cassandra'],
	'apache-couchdb': ['couchdb'],
	clickhouse: ['clickhouse-server'],
	docker: ['docker-ce', 'docker.io'],
	elementsynapse: ['matrix-synapse-py3'],
	foldingathome: ['fah-client'],
	gitlab: ['gitlab-ce', 'gitlab-ee'],
	graylog: ['graylog-server'],
	infisical: ['infisical-core'],
	influxdb: ['influxdb3-core', 'influxdb2', 'influxdb'],
	jellyfin: ['jellyfin-server'],
	kiwix: ['kiwix-tools'],
	mariadb: ['mariadb-server'],
	minarca: ['minarca-server'],
	mongodb: ['mongodb-org-server'],
	mqtt: ['mosquitto'],
	mysql: ['mysql-community-server'],
	'obsidian-livesync': ['couchdb'],
	omv: ['openmediavault'],
	onlyoffice: ['onlyoffice-documentserver'],
	'openziti-tunnel': ['ziti-edge-tunnel'],
	'owntracks-recorder': ['ot-recorder'],
	passbolt: ['passbolt-ce-server'],
	plex: ['plexmediaserver'],
	postgresql: ['postgresql-19', 'postgresql-18', 'postgresql-17', 'postgresql-16', 'postgresql-15', 'postgresql-14'],
	powerdns: ['pdns-server'],
	'proxmox-mail-gateway': ['proxmox-mailgateway-container', 'proxmox-mailgateway'],
	rabbitmq: ['rabbitmq-server'],
	redis: ['redis-server'],
	resiliosync: ['resilio-sync'],
	sqlserver2022: ['mssql-server'],
	sqlserver2025: ['mssql-server'],
	transmission: ['transmission-daemon'],
	urbackupserver: ['urbackup-server'],
	valkey: ['valkey-server'],
	wazuh: ['wazuh-manager'],
	xwiki: ['xwiki-common'],
	zabbix: ['zabbix-server-pgsql', 'zabbix-server-mysql']
};
/** Called the same as their script. Only listed so that the tests can compare them with the agent. */
const sameName = [
	'apt-cacher-ng', 'aria2', 'audiobookshelf', 'chirpstack', 'clamav', 'cloudflared', 'cloudpanel', 'cockpit', 'ddclient', 'deconz', 'defguard',
	'elasticsearch', 'evcc', 'fhem', 'globaleaks', 'grafana', 'haproxy', 'homebridge', 'hyperhdr', 'hyperion', 'inventree', 'itsm-ng', 'jenkins',
	'jitsi-meet', 'lldap', 'loki', 'mattermost', 'neo4j', 'netbird', 'nextdns', 'nomad', 'notifiarr', 'ntfy', 'ntopng', 'nzbget', 'openhab', 'openziti-controller',
	'orb', 'podman', 'proxmox-backup-server', 'proxmox-datacenter-manager', 'sftpgo', 'smokeping', 'squid', 'step-ca', 'syncthing', 'telegraf', 'teleport',
	'tvheadend', 'twingate-connector', 'unbound', 'weewx', 'yunohost', 'zammad', 'zerotier-one'
];
/** The packages an app may come from. Only one of them is installed. */
export const packagesOf = (script: string): string[] => packages[script] ?? [script];
export const packagedScripts = [...Object.keys(packages), ...sameName];

/** Containers without an app */
export const plainSystems = new Set([
	'almalinux', 'alpine', 'amazonlinux', 'archlinux', 'centos', 'debian', 'devuan', 'fedora', 'gentoo', 'kalilinux', 'linuxmint', 'openeuler', 'opensuse',
	'oraclelinux', 'rockylinux', 'ubuntu'
]);
