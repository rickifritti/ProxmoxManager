import { expect, it } from 'vitest';
import { parseForeign, withoutTurning } from '../../src/lib/server/foreign-json.ts';

const codes = [0x061c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069];

it('entfernt Zeichen, die die Schreibrichtung ändern', () => {
	for (const code of codes) {
		const character = String.fromCharCode(code);
		expect(withoutTurning(`a${character}b`)).toBe('ab');
		const expected = { list: [{ text: 'ab' }] };
		expect(parseForeign(JSON.stringify({ list: [{ text: `a${character}b` }] })), code.toString(16)).toEqual(expected);
		const hex = code.toString(16).padStart(4, '0');
		expect(parseForeign(`{"list":[{"text":"a\\u${hex}b"}]}`), hex).toEqual(expected);
		expect(parseForeign(`{"list":[{"text":"a\\u${hex.toUpperCase()}b"}]}`), hex).toEqual(expected);
	}
});
it('lässt alles andere in Ruhe', () => {
	const value = { text: 'Grüße 👨‍👩‍👧 – „x“\u00a0\u2009', path: 'C:\\u202e', number: 1.5, nothing: null, yes: true };
	expect(parseForeign(JSON.stringify(value))).toEqual(value);
	expect(() => parseForeign('<html>')).toThrow();
});
