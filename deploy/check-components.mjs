// Looks for known vulnerabilities in everything that a release is made of. Runs every
// week on GitHub, see .github/workflows/components.yml, and by hand like this:
//   node deploy/check-components.mjs
// Ends with 1 if there is something to do, and with 2 if not everything could be checked.
import { execFile } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const GOVULNCHECK = 'golang.org/x/vuln/cmd/govulncheck@v1.11.0';

/**
 * `todo`: needs a release. Otherwise it is only good to know.
 * @typedef {{ part: string, text: string, todo: boolean, severity?: string, url?: string }} Finding
 */

/** How soon a release with the fix should follow. The same is in SECURITY.md. @param {string | undefined} severity */
export function deadline(severity) {
	if (severity === 'critical') return 'innerhalb von 7 Tagen';
	if (severity === 'high') return 'innerhalb von 30 Tagen';
	if (severity === undefined) return 'je nach Schwere, siehe Link';
	return 'mit dem nächsten Release';
}

/** @param {string} version */
const numbers = (version) => version.replace(/^(v|go)/, '').split('.').map(Number);
/** @param {string} a @param {string} b */
export function isNewer(a, b) {
	const [x, y] = [numbers(a), numbers(b)];
	for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
	return false;
}

/**
 * The answer of `npm audit --json`
 * @param {any} report
 * @returns {Finding[]}
 */
export function npmFindings(report) {
	if (!report?.vulnerabilities || !report.metadata) throw new Error(`npm audit: ${report?.message ?? report?.error?.summary ?? 'unerwartete Antwort'}`);
	/** @type {Map<string, Finding>} */
	const found = new Map();
	for (const entry of Object.values(report.vulnerabilities)) {
		// A plain name only points to another entry of this list.
		for (const hole of entry.via) if (typeof hole === 'object') found.set(`${hole.name} ${hole.url}`, { part: `npm: ${hole.name}`, text: hole.title, todo: true, severity: hole.severity, url: hole.url });
	}
	return [...found.values()];
}

/**
 * @param {string} current for example v24.24.0
 * @param {{ version: string, security: boolean }[]} index https://nodejs.org/dist/index.json
 * @param {Record<string, { end: string }>} schedule
 * @param {string} today for example 2026-12-27
 * @returns {Finding[]}
 */
export function nodeFindings(current, index, schedule, today) {
	const line = `${current.split('.')[0]}.`;
	if (!index.some(({ version }) => version === current)) throw new Error(`Node.js ${current} steht nicht in der Liste`);
	const newer = index.filter(({ version }) => version.startsWith(line) && isNewer(version, current));
	const latest = newer.reduce((best, { version }) => (isNewer(version, best) ? version : best), current);
	const end = schedule[line.slice(0, -1)]?.end;
	if (!end) throw new Error(`Für Node.js ${line} fehlt das Ende der Pflege`);
	/** @type {Finding[]} */
	const findings = [];
	if (newer.length > 0) {
		const security = newer.some((entry) => entry.security);
		findings.push({
			part: `Node.js ${current}`, todo: security, url: `https://nodejs.org/en/blog/release/${latest}`,
			text: `${latest} ist verfügbar${security ? ' und schließt Sicherheitslücken' : ', ohne Sicherheitslücken zu schließen'}`
		});
	}
	if (end <= today) findings.push({ part: `Node.js ${current}`, todo: true, text: `wird seit ${end} nicht mehr gepflegt`, url: 'https://nodejs.org/en/about/previous-releases' });
	return findings;
}

/**
 * @param {string} current for example go1.26.12
 * @param {{ version: string, stable: boolean }[]} list https://go.dev/dl/?mode=json, the versions that still get fixes
 * @returns {Finding[]}
 */
export function goFindings(current, list) {
	if (list.length === 0) throw new Error('Die Liste der Go-Versionen ist leer');
	const line = `${current.split('.').slice(0, 2).join('.')}.`;
	const latest = list.find(({ version, stable }) => stable && version.startsWith(line))?.version;
	const url = 'https://go.dev/doc/devel/release';
	if (!latest) return [{ part: `Go ${current.slice(2)}`, todo: true, text: 'wird nicht mehr gepflegt', url }];
	// Whether that matters for the agent is what govulncheck tells.
	return isNewer(latest, current) ? [{ part: `Go ${current.slice(2)}`, todo: false, text: `${latest} ist verfügbar`, url }] : [];
}

/**
 * What govulncheck says about the code of the agent. `go run` ends with 1 itself and only prints the code of the program.
 * @param {{ status: number, stdout: string, stderr: string }} result
 * @returns {Finding[]}
 */
export function agentFindings({ status, stdout, stderr }) {
	if (status === 0) return [];
	const found = [...stdout.matchAll(/^Vulnerability #\d+: (GO-\d+-\d+)\n([\s\S]+?)\n\s+More info:/gm)];
	if (!/^exit status 3$/m.test(stderr) || found.length === 0) throw new Error(stderr.trim().split('\n').at(-1) || 'govulncheck hat nicht geantwortet');
	return found.map(([, id = '', text = '']) => ({ part: 'Update Agent (Go)', text: text.trim().replace(/\s+/g, ' '), todo: true, url: `https://pkg.go.dev/vuln/${id}` }));
}

/** @param {Finding[]} findings @param {string[]} failed */
export function report(findings, failed) {
	const cell = (/** @type {string} */ text) => text.replaceAll('|', '\\|').replaceAll('\n', ' ');
	const lines = ['## Bausteine von ProxmoxManager', ''];
	const [todo, notes] = [findings.filter((entry) => entry.todo), findings.filter((entry) => !entry.todo)];
	if (todo.length > 0) {
		lines.push('| Baustein | Lücke | Schwere | Release mit Fix |', '|---|---|---|---|');
		for (const { part, text, severity, url } of todo) lines.push(`| ${cell(part)} | ${url ? `[${cell(text)}](${url})` : cell(text)} | ${severity ?? 'unbekannt'} | ${deadline(severity)} |`);
		lines.push('', 'Wird eine Lücke schon ausgenutzt, gelten immer 7 Tage.');
	} else if (failed.length === 0) lines.push('Keine bekannten Lücken.');
	if (notes.length > 0) lines.push('', '**Gut zu wissen**', '', ...notes.map(({ part, text, url }) => `- ${part}: ${text}${url ? ` (${url})` : ''}`));
	// Whatever could not be checked must never look like "no vulnerabilities".
	if (failed.length > 0) lines.push('', '**Nicht geprüft**', '', ...failed.map((text) => `- ${text}`));
	return `${lines.join('\n')}\n`;
}

/** @param {string} url */
async function load(url) {
	const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
	if (!response.ok) throw new Error(`${url}: ${response.status}`);
	return response.json();
}

/**
 * Does not wait in a way that stops everything else: the time for the downloads would run out meanwhile.
 * @param {string} command @param {string[]} args @param {import('node:child_process').ExecFileOptions} options
 * @returns {Promise<{ status: number, stdout: string, stderr: string }>}
 */
export const run = (command, args, options) =>
	new Promise((done, reject) => {
		execFile(command, args, { ...options, encoding: 'utf8', maxBuffer: 2 ** 26 }, (error, stdout, stderr) => {
			// An exit code is an answer. Anything else means that it did not start or took too long.
			if (error && typeof error.code !== 'number') reject(error);
			else done({ status: Number(error?.code ?? 0), stdout, stderr });
		});
	});

async function checkNpm() {
	// It ends with 1 if it finds something. The answer says so too.
	const { stdout } = await run('npm', ['audit', '--package-lock-only', '--json'], { cwd: join(ROOT, 'app'), timeout: 60_000 });
	return npmFindings(JSON.parse(stdout));
}

async function checkNode() {
	const current = /^NODE=(v\S+)$/m.exec(readFileSync(join(ROOT, 'deploy/build-release.sh'), 'utf8'))?.[1];
	if (!current) throw new Error('In deploy/build-release.sh fehlt die Version von Node.js');
	const [index, schedule] = await Promise.all([load('https://nodejs.org/dist/index.json'), load('https://raw.githubusercontent.com/nodejs/Release/main/schedule.json')]);
	return nodeFindings(current, index, schedule, new Date().toISOString().slice(0, 10));
}

const goVersion = () => {
	const current = /^toolchain (go\S+)$/m.exec(readFileSync(join(ROOT, 'helper/go.mod'), 'utf8'))?.[1];
	if (!current) throw new Error('In helper/go.mod fehlt die Zeile „toolchain“');
	return current;
};
const checkGo = async () => goFindings(goVersion(), await load('https://go.dev/dl/?mode=json'));

/** The code of the agent, with the Go version it is built with */
async function checkAgent() {
	const env = { ...process.env, GOTOOLCHAIN: goVersion() };
	const result = await run('go', ['run', GOVULNCHECK, './...'], { cwd: join(ROOT, 'helper'), env, timeout: 300_000 });
	console.log(result.stdout);
	return agentFindings(result);
}

if (import.meta.main) {
	const checks = Object.entries({ 'npm-Pakete': checkNpm, 'Node.js': checkNode, Go: checkGo, 'Code des Update Agents': checkAgent });
	const results = await Promise.allSettled(checks.map(([, check]) => check()));
	const findings = results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
	const failed = results.flatMap((result, index) => (result.status === 'rejected' ? [`${checks[index]?.[0]}: ${result.reason instanceof Error ? result.reason.message : result.reason}`] : []));
	const text = report(findings, failed);
	console.log(text);
	if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
	process.exitCode = findings.some((entry) => entry.todo) ? 1 : failed.length > 0 ? 2 : 0;
}
