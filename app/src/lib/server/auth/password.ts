import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const COST = { N: 2 ** 17, r: 8, p: 1 };
const KEY_LENGTH = 32;
export const MIN_PASSWORD_LENGTH = 12;

function derive(password: string, salt: Buffer, cost: typeof COST): Promise<Buffer> {
	const options: ScryptOptions = { ...cost, maxmem: 256 * cost.N * cost.r };
	return new Promise((resolve, reject) => {
		scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, options, (error, key) =>
			error ? reject(error) : resolve(key)
		);
	});
}

// Each run needs about 128 MB. Running them one by one keeps parallel login
// attempts from exhausting the memory of a small container.
let queue: Promise<unknown> = Promise.resolve();
function oneByOne<T>(job: () => Promise<T>): Promise<T> {
	const run = queue.then(job, job);
	queue = run.catch(() => undefined);
	return run;
}

export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(16);
	const key = await oneByOne(() => derive(password, salt, COST));
	return ['scrypt', COST.N, COST.r, COST.p, salt.toString('hex'), key.toString('hex')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
	const [scheme, N, r, p, salt, hash] = stored.split('$');
	if (scheme !== 'scrypt' || !N || !r || !p || !salt || !hash) return false;
	const expected = Buffer.from(hash, 'hex');
	const cost = { N: Number(N), r: Number(r), p: Number(p) };
	const actual = await oneByOne(() => derive(password, Buffer.from(salt, 'hex'), cost));
	return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Compared against when the user does not exist, so both cases take equally long. */
export const DUMMY_HASH = `scrypt$${COST.N}$${COST.r}$${COST.p}$${'00'.repeat(16)}$${'00'.repeat(32)}`;
