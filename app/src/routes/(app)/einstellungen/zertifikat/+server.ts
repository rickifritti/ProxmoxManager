import { readFile } from 'node:fs/promises';
import { error } from '@sveltejs/kit';
import { getConfig } from '#lib/server/config.ts';
import type { RequestHandler } from './$types';

/** Only the public certificate of the CA, never its key. */
export const GET: RequestHandler = async () => {
	const file = getConfig().appCaFile;
	if (!file) error(404, 'Hier gibt es kein eigenes Zertifikat.');
	const pem = await readFile(file, 'utf8');
	if (!/^-----BEGIN CERTIFICATE-----[^-]+-----END CERTIFICATE-----\s*$/.test(pem)) error(500, 'Das Zertifikat ist nicht lesbar.');
	return new Response(pem, {
		headers: {
			'content-type': 'application/x-x509-ca-cert',
			'content-disposition': 'attachment; filename="proxmoxmanager-ca.crt"'
		}
	});
};
