/** A version of this app such as 1.4.0, or 1.4.0-beta.1 for testing. deploy/container/update.mjs knows the same names. */
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.([1-9]\d*))?$/;

export const isVersion = (value: string) => VERSION.test(value);
export const isBeta = (version: string) => VERSION.exec(version)?.[4] !== undefined;
/** The version that a beta leads to */
export const finalOf = (version: string) => version.replace(/-.*$/, '');

/** Above 0 if a is newer than b. A beta is older than its final version. Both have to be versions. */
export function compareVersions(a: string, b: string): number {
	const [x, y] = [a, b].map((version) => VERSION.exec(version)!.slice(1).map((part) => (part === undefined ? Infinity : Number(part))));
	const at = x!.findIndex((part, index) => part !== y![index]);
	return at < 0 ? 0 : x![at]! > y![at]! ? 1 : -1;
}
