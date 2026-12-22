// Creates the login or changes its password: npm run set-password
import { resolve } from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { MIN_PASSWORD_LENGTH } from '../src/lib/server/auth/password.ts';
import { setPassword } from '../src/lib/server/auth/users.ts';
import { openDatabase } from '../src/lib/server/db/index.ts';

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

const name = (await ask('Name: ')).trim();
if (!name || name.length > 100) stop('Der Name fehlt oder ist zu lang.');
const password = await ask(`Passwort (mindestens ${MIN_PASSWORD_LENGTH} Zeichen): `, true);
if (password.length < MIN_PASSWORD_LENGTH) stop('Das Passwort ist zu kurz.');
if (password.length > 200) stop('Das Passwort ist zu lang.');
if ((await ask('Passwort wiederholen: ', true)) !== password) stop('Die Passwörter sind verschieden.');
prompt.close();

const db = openDatabase(resolve(process.env.DATA_DIR?.trim() || 'data', 'app.db'));
await setPassword(db, name, password);
db.close();
console.log(`Fertig. ${name} kann sich jetzt anmelden.`);
