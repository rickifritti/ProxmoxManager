import type { Texts } from '../index.ts';
import { pluralOf } from '../plural.ts';

const plural = pluralOf('en');

export default {
	severity: { unknown: 'Score unknown', critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' },
	closes: (count, best) => `Fixes ${plural(count, { one: '1 vulnerability', other: `${count} vulnerabilities` })}${best === null ? '' : `, highest score ${best}`}`,
	closesNone: 'Fixes no known vulnerabilities',
	unknownFor: (count) => `Unknown for ${plural(count, { one: '1 package', other: `${count} packages` })}`,
	unclearFor: (count) => `${plural(count, { one: '1 more advisory is', other: `${count} more advisories are` })} unclear`,
	unclear: 'Unclear means that the project does not say for sure which versions are affected.',
	silent: 'This project has not published any security advisories on GitHub yet.',
	appDetails: (name) => `${name}: vulnerabilities`,
	unknown: 'Unknown which vulnerabilities this fixes',
	checking: 'Looking up vulnerabilities …',
	oldHelper: 'The Update Agent is too old to look up vulnerabilities.',
	details: (name) => `${name}: packages and vulnerabilities`,
	exploited: (count) => `${count} already exploited`,
	isExploited: 'Already exploited',
	offline: 'Not everything could be looked up. The app will try again later.',
	exploitedUnknown: 'Unknown whether any of them are already exploited.',
	moreIn: (count, name) => `${count} more in ${name}`,
	proxmoxPackages: 'There is no data here for packages from Proxmox, including the kernel. Update them anyway.',
	unknownTitle: 'Unknown',
	withoutTitle: 'Without known vulnerabilities',
	notCounted: (packages) => `Not counted here: ${packages}.`,
	hostKernel: 'The host uses the kernel from Proxmox.',
	containerKernel: 'Containers use the kernel of the host.',
	missing: (count) => plural(count, { one: '1 more package is not listed here.', other: `${count} more packages are not listed here.` }),
	isNew: (version) => `new, ${version}`,
	packages: (names) => `Packages: ${names}`,
	foreign: 'Not from Debian or Ubuntu',
	packedAgain: (program) => `Same version of ${program}, only packaged again`
} satisfies Texts['security'];
