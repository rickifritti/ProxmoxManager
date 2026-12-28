import { pluralOf } from '../plural.ts';

const plural = pluralOf('de');

/** The security holes that updates close */
export default {
	severity: { unknown: 'Score unbekannt', critical: 'Kritisch', high: 'Hoch', medium: 'Mittel', low: 'Niedrig' },
	closes: (count: number, best: string | null) => `Schließt ${plural(count, { one: '1 Lücke', other: `${count} Lücken` })}${best === null ? '' : `, höchster Score ${best}`}`,
	closesNone: 'Schließt keine bekannten Lücken',
	/** Follows one of the two above */
	unknownFor: (count: number) => `Bei ${plural(count, { one: '1 Paket', other: `${count} Paketen` })} unbekannt`,
	/** Advisories of an app */
	unclearFor: (count: number) => `${plural(count, { one: '1 weitere Meldung ist', other: `${count} weitere Meldungen sind` })} unklar`,
	unclear: 'Unklar heißt: Das Projekt sagt nicht eindeutig, welche Versionen betroffen sind.',
	silent: 'Dieses Projekt hat auf GitHub noch keine Sicherheitsmeldungen veröffentlicht.',
	appDetails: (name: string) => `${name}: Lücken`,
	unknown: 'Unbekannt, welche Lücken das schließt',
	checking: 'Lücken werden abgefragt …',
	oldHelper: 'Für die Lücken ist der Update Agent zu alt.',
	details: (name: string) => `${name}: Pakete und Lücken`,
	exploited: (count: number) => plural(count, { one: '1 wird schon ausgenutzt', other: `${count} werden schon ausgenutzt` }),
	isExploited: 'Wird schon ausgenutzt',
	offline: 'Nicht alles ließ sich abfragen. Die App versucht es später noch einmal.',
	exploitedUnknown: 'Unbekannt, ob Lücken schon ausgenutzt werden.',
	moreIn: (count: number, name: string) => `${count} weitere bei ${name}`,
	proxmoxPackages: 'Für Pakete von Proxmox, auch für den Kernel, gibt es hier keine Daten. Aktualisiere sie trotzdem.',
	unknownTitle: 'Unbekannt',
	withoutTitle: 'Ohne bekannte Lücken',
	notCounted: (packages: string) => `Hier nicht berücksichtigt: ${packages}.`,
	hostKernel: 'Der Host nutzt den Kernel von Proxmox.',
	containerKernel: 'Container nutzen den Kernel vom Host.',
	missing: (count: number) => plural(count, { one: '1 weiteres Paket ist hier nicht aufgeführt.', other: `${count} weitere Pakete sind hier nicht aufgeführt.` }),
	isNew: (version: string) => `neu, ${version}`,
	packages: (names: string) => `Pakete: ${names}`,
	foreign: 'Kommt nicht von Debian oder Ubuntu',
	packedAgain: (program: string) => `Gleiche Version von ${program}, nur neu gepackt`
};
