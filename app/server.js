// Starts the built app: https in normal operation, plain http only for the demo.
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { networkInterfaces } from 'node:os';
import process from 'node:process';

function stop(message) {
	console.error(message);
	process.exit(1);
}

const demo = process.env.DEMO === '1';
const host = process.env.HOST || (demo ? '127.0.0.1' : '0.0.0.0');
const port = Number(process.env.PORT || (demo ? 3000 : 443));
if (!Number.isInteger(port) || port < 1 || port > 65535) stop('PORT ist ungültig.');
if (!existsSync(new URL('./build/handler.js', import.meta.url))) {
	stop('Die App ist noch nicht gebaut. Führe zuerst "npm run build" aus.');
}

let tls = null;
if (!demo) {
	const { TLS_CERT_FILE, TLS_KEY_FILE } = process.env;
	if (!TLS_CERT_FILE || !TLS_KEY_FILE) {
		stop('Ohne HTTPS startet die App nicht: TLS_CERT_FILE und TLS_KEY_FILE fehlen. Siehe docs/installation.md.');
	}
	try {
		tls = {
			cert: readFileSync(TLS_CERT_FILE),
			key: readFileSync(TLS_KEY_FILE),
			minVersion: 'TLSv1.2'
		};
	} catch (error) {
		stop(`Zertifikat oder Schlüssel nicht lesbar: ${error.message}`);
	}
}

// Set by this server on every request, so a client cannot choose the value.
process.env.PROTOCOL_HEADER = 'x-app-protocol';
delete process.env.ADDRESS_HEADER;
delete process.env.HOST_HEADER;
const { handler } = await import('./build/handler.js').catch((error) => stop(error.message));

const listener = (req, res) => {
	req.headers['x-app-protocol'] = tls ? 'https' : 'http';
	// Here and not only in the hooks, because files such as scripts and pictures do not pass those.
	res.setHeader('x-content-type-options', 'nosniff');
	handler(req, res, () => {
		res.statusCode = 404;
		res.end();
	});
};
const server = tls ? https.createServer(tls, listener) : http.createServer(listener);

server.on('error', (error) => {
	stop(
		error.code === 'EADDRINUSE'
			? `Port ${port} ist schon belegt. Anderer Port: PORT=3100 davor setzen.`
			: `Start fehlgeschlagen: ${error.message}`
	);
});
server.listen(port, host, () => {
	const scheme = tls ? 'https' : 'http';
	const suffix = port === (tls ? 443 : 80) ? '' : `:${port}`;
	const open = host === '0.0.0.0' || host === '::';
	const names = open
		? Object.values(networkInterfaces())
				.flat()
				.filter((entry) => entry && entry.family === 'IPv4' && !entry.internal)
				.map((entry) => entry.address)
		: [host === '127.0.0.1' ? 'localhost' : host];
	if (demo && open) names.unshift('localhost');
	console.log(demo ? 'Demo läuft (Name: demo, Passwort: demo):' : 'App läuft:');
	for (const name of names) console.log(`  ${scheme}://${name}${suffix}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
	process.on(signal, () => {
		server.close(() => process.exit(0));
		server.closeIdleConnections();
		setTimeout(() => process.exit(0), 5000).unref();
	});
}
