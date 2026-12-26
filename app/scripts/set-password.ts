// Creates the login or changes its password: npm run set-password
import { resolve } from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { BACKGROUND, languages, toLanguage } from '../src/lib/i18n/index.ts';
import { MIN_PASSWORD_LENGTH, passwordProblem } from '../src/lib/server/auth/password-rules.ts';
import { hasSecondFactor, removeSecondFactor } from '../src/lib/server/auth/second-factor.ts';
import { setPassword } from '../src/lib/server/auth/users.ts';
import { openDatabase } from '../src/lib/server/db/index.ts';

// deploy/container/password.sh passes the language on.
const { login } = languages[toLanguage(process.env.APP_LANGUAGE) ?? BACKGROUND].texts;
const text = login.console;

let hidden = false;
const output = new Writable({
	write(chunk, _encoding, done) {
		if (!hidden) process.stdout.write(chunk);
		done();
	}
});
const prompt = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
const lines = prompt[Symbol.asyncIterator]();

async function ask(question: string, secret = false): Promise<string> {
	process.stdout.write(question);
	hidden = secret;
	const { value } = await lines.next();
	hidden = false;
	if (secret) process.stdout.write('\n');
	return typeof value === 'string' ? value : '';
}

function stop(message: string): never {
	console.error(message);
	process.exit(1);
}

const name = (await ask(`${login.name}: `)).trim();
if (!name || name.length > 100) stop(text.noName);
const password = await ask(text.password(MIN_PASSWORD_LENGTH), true);
const problem = passwordProblem(password, name);
if (problem) stop(login.rules[problem]);
if ((await ask(text.again, true)) !== password) stop(login.rules.different);

const db = openDatabase(resolve(process.env.DATA_DIR?.trim() || 'data', 'app.db'));
await setPassword(db, name, password);
const { id } = db.prepare('SELECT id FROM users WHERE name = ?').get(name) as { id: number };
if (hasSecondFactor(db, id) && /^(j|ja|y|yes)$/i.test((await ask(text.factor)).trim())) {
	removeSecondFactor(db, id);
	console.log(text.factorOff);
}
prompt.close();
db.close();
console.log(text.finished(name));
