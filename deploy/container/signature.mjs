// Whether the files of a release are really from the project. The signature is
// made with a key that is not on GitHub, see deploy/sign.mjs.
import { createPublicKey, verify } from 'node:crypto';

/** Names the version and the checksum of every package */
export const SUMS = 'SHA256SUMS';
export const SIGNATURE = 'SHA256SUMS.sig';
/** Next to this file. One key per line, and one of them has to fit. The first one is for the command for the hosts. */
export const KEYS = 'release-key.txt';

/** @param {string} content */
export const readKeys = (content) => content.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));

/**
 * The checksum of each file, or null if the signature or the version is wrong.
 * @param {{ sums: Buffer, signature: Buffer, keys: string[], version: string }} input
 * @returns {Map<string, string> | null}
 */
export function signedSums({ sums, signature, keys, version }) {
	const signed = keys.some((key) => verify(null, sums, createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }), signature));
	const [title, ...lines] = sums.toString('utf8').split('\n');
	// Otherwise an old release with a good signature could pretend to be a new one.
	// The old name of the app, see deploy/sign.mjs
	if (!signed || title !== `ProxmoxManager ${version}`) return null;
	return new Map(lines.flatMap((line) => {
		const [, sum, name] = /^([0-9a-f]{64}) {2}(\S+)$/.exec(line) ?? [];
		return sum && name ? [/** @type {const} */ ([name, sum])] : [];
	}));
}
