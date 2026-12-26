import { isCommon } from './common-passwords.ts';

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;

/** Why a new password is refused, or null. The names are those of the texts in login.rules. */
export function passwordProblem(password: string, name: string): 'short' | 'long' | 'common' | null {
	if (password.length < MIN_PASSWORD_LENGTH) return 'short';
	if (password.length > MAX_PASSWORD_LENGTH) return 'long';
	return isCommon(password, name) ? 'common' : null;
}
