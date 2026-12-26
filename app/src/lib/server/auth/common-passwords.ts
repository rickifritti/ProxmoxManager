import { readFileSync } from 'node:fs';

/**
 * The 3000 most common passwords that are long enough here, and a few that suggest themselves with this app.
 * Made from "xato-net-10-million-passwords" of SecLists, MIT License, Copyright (c) 2018 Daniel Miessler,
 * https://github.com/danielmiessler/SecLists
 */
const read = () => new Set(readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8').split('\n').filter(Boolean));

/** Whether others would guess it early. Upper and lower case make no difference. */
export function isCommon(password: string, name: string): boolean {
	const plain = password.normalize('NFKC').toLowerCase();
	return plain === name.normalize('NFKC').toLowerCase() || read().has(plain);
}
