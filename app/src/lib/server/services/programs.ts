import type { HelperPackage } from '../helper/source.ts';

/**
 * The lists of OSV.dev that know programs by their own version. The one for Go names most
 * holes by their number at GitHub or Go, so vulnerabilities.ts asks for the CVE of each.
 */
export type ProgramList = 'Bitnami' | 'Go';

interface Program {
	/** For the reader */
	label: string;
	/** Bitnami if it is missing */
	list?: ProgramList;
	/** Its name in that list. For Go it can depend on the first number of the version. */
	name: string | ((major: string) => string);
	/** The source package, as the makers of the program or a well-known repository call it */
	source: RegExp;
	/**
	 * An old version that certainly has holes. OSV.dev answers "none" for a name it does not
	 * know, so without a hole here the program counts as unknown.
	 */
	probe: string;
	/** The package brings other programs along. So it is never said that an update closes nothing. */
	bundles?: true;
}

/**
 * Only programs whose data was compared with real updates (2026-12-28).
 * Not in here: Docker, because from version 29 on its entries do not say what closed a hole,
 * and MySQL, InfluxDB, Zabbix and Jellyfin, because nothing is known about them there.
 */
const programs: Program[] = [
	{ label: 'PHP', name: 'php', source: /^php\d\.\d$/, probe: '8.4.1' },
	{ label: 'Node.js', name: 'node', source: /^nodejs$/, probe: '22.0.0' },
	{ label: 'Java', name: 'java', source: /^(temurin-\d+-(jdk|jre)|java-\d+-amazon-corretto-jdk|openjdk-\d+)$/, probe: '21.0.1' },
	{ label: 'Apache', name: 'apache', source: /^apache2$/, probe: '2.4.58' },
	{ label: 'Tomcat', name: 'tomcat', source: /^tomcat\d+$/, probe: '10.1.20' },
	{ label: 'nginx', name: 'nginx', source: /^nginx$/, probe: '1.26.0' },
	{ label: 'HAProxy', name: 'haproxy', source: /^haproxy$/, probe: '3.0.0' },
	{ label: 'MariaDB', name: 'mariadb', source: /^mariadb(-\d+\.\d+)?$/, probe: '11.4.1' },
	{ label: 'PostgreSQL', name: 'postgresql', source: /^postgresql-\d+$/, probe: '17.0.0' },
	{ label: 'MongoDB', name: 'mongodb', source: /^mongodb-org(-(server|mongos|database))?$/, probe: '7.0.0' },
	{ label: 'Redis', name: 'redis', source: /^redis$/, probe: '7.2.0' },
	{ label: 'Valkey', name: 'valkey', source: /^valkey$/, probe: '8.0.0' },
	{ label: 'Elasticsearch', name: 'elasticsearch', source: /^elasticsearch$/, probe: '8.10.0' },
	{ label: 'Kibana', name: 'kibana', source: /^kibana$/, probe: '8.15.0' },
	{ label: 'Grafana', name: 'grafana', source: /^grafana(-enterprise)?$/, probe: '11.0.0' },
	{ label: 'RabbitMQ', name: 'rabbitmq', source: /^rabbitmq-server$/, probe: '3.12.0' },
	{ label: 'GitLab', name: 'gitlab', source: /^gitlab-[ce]e$/, probe: '17.0.0', bundles: true },
	{ label: 'Jenkins', name: 'jenkins', source: /^jenkins$/, probe: '2.440.0' },
	{ label: '.NET', name: 'dotnet', source: /^dotnet-runtime-\d+\.\d+$/, probe: '8.0.0' },
	{ label: 'ASP.NET Core', name: 'aspnet-core', source: /^aspnetcore-runtime-\d+\.\d+$/, probe: '8.0.0' },
	{ label: 'Python', name: 'python', source: /^python3\.\d+$/, probe: '3.12.0' },
	{ label: 'Logstash', name: 'logstash', source: /^logstash$/, probe: '8.10.0' },
	{ label: 'Cassandra', name: 'cassandra', source: /^cassandra$/, probe: '4.1.0' },
	{ label: 'CouchDB', name: 'couchdb', source: /^couchdb$/, probe: '3.3.0' },
	{ label: 'Vault', name: 'vault', source: /^vault$/, probe: '1.15.0' },
	{ label: 'Consul', name: 'consul', source: /^consul$/, probe: '1.18.0' },
	// containerd.io also holds runc, which has holes of its own.
	{
		label: 'containerd', list: 'Go', source: /^containerd\.io$/, probe: '1.7.0', bundles: true,
		name: (major) => `github.com/containerd/containerd${major === '1' ? '' : `/v${major}`}`
	},
	{ label: 'Caddy', list: 'Go', name: 'github.com/caddyserver/caddy/v2', source: /^caddy$/, probe: '2.7.0' },
	{ label: 'CrowdSec', list: 'Go', name: 'github.com/crowdsecurity/crowdsec', source: /^crowdsec$/, probe: '1.7.0' },
	{ label: 'NetBird', list: 'Go', name: 'github.com/netbirdio/netbird', source: /^netbird$/, probe: '0.28.0' },
	{ label: 'GitHub CLI', list: 'Go', name: 'github.com/cli/cli/v2', source: /^gh$/, probe: '2.40.0' }
];

/**
 * The version of the program itself: "8.4.29" of "8.4.29-1+debsuryorg13.1+1". null if that would
 * leave out something that matters, such as "~rc1" or the "+security-01" of Grafana.
 */
export function programVersion(version: string): string | null {
	const [, number, rest] = /^(?:\d+:)?(\d+(?:\.\d+)*)(.*)$/.exec(version) ?? [];
	if (!number || !/^([-+~]|$)/.test(rest!) || /^[-+~]\.?(rc|alpha|beta|preview|pre|dev|snapshot|security)/i.test(rest!)) return null;
	// Java adds zeros and its build number: "21.0.5.0.0+11".
	return number.split('.').slice(0, 3).join('.');
}

interface Lookup {
	name: string;
	version: string;
}
export interface ProgramUpdate {
	label: string;
	list: ProgramList;
	from: Lookup;
	to: Lookup;
	probe: Lookup;
	bundles: boolean;
	/** Only the package is new, the program is the same. */
	same: boolean;
}
/** null: from Debian or Ubuntu, not in the list, or a version that cannot be compared */
export function programUpdate({ foreign, source, sourceFrom, sourceTo }: HelperPackage): ProgramUpdate | null {
	const program = foreign && source && programs.find((entry) => entry.source.test(source));
	if (!program || !sourceFrom || !sourceTo) return null;
	const [from, to] = [programVersion(sourceFrom), programVersion(sourceTo)];
	if (!from || !to) return null;
	const { label, list = 'Bitnami', name, probe, bundles = false } = program;
	const lookup = (version: string): Lookup => ({ name: typeof name === 'string' ? name : name(version.split('.')[0]!), version });
	return { label, list, from: lookup(from), to: lookup(to), probe: lookup(probe), bundles, same: from === to };
}
