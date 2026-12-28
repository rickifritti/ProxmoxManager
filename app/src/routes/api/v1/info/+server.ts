import { readFileSync } from 'node:fs';
import { API_LEVEL } from '#lib/server/api.ts';
import { getConfig } from '#lib/server/config.ts';
import { DEMO_PASSWORD, DEMO_USER } from '#lib/server/demo-setup.ts';
import type { RequestHandler } from './$types';

function readCa(file: string | null): string | null {
	try {
		return file && readFileSync(file, 'utf8');
	} catch {
		return null;
	}
}

/**
 * Tells an app that it has found the right server, before anyone signs in. No version, that is nobody's business yet.
 * `ca`: the public certificate that the one of this server is signed with. It stays when the other is renewed.
 */
export const GET: RequestHandler = () => {
	const { demo, appCaFile } = getConfig();
	return Response.json({ app: 'proxmoxmanager', api: API_LEVEL, ca: readCa(appCaFile), demo: demo ? { name: DEMO_USER, password: DEMO_PASSWORD } : null });
};
