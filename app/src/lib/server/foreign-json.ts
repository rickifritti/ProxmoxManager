/**
 * Characters that cannot be seen but turn the direction of the text around them.
 * A container could use them in its log to make a line read differently from what it says.
 */
const TURNING = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export const withoutTurning = (text: string): string => text.replace(TURNING, '');

/** Reads an answer of Proxmox or of an agent. Throws like JSON.parse. */
export function parseForeign(raw: string): unknown {
	const text = withoutTurning(raw);
	// They can also be written as \u202e. Looking at every value takes time, so only if there may be one.
	return /\\u(061c|20[026])/i.test(text) ? JSON.parse(text, (_key, value: unknown) => (typeof value === 'string' ? withoutTurning(value) : value)) : JSON.parse(text);
}
