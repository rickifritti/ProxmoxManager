import { t } from '../i18n/index.ts';
import { byDanger, closedHoles, scoreText, securityText, severity } from '../security.ts';
import { jobName, runShare, stepState, stepsOf } from '../updates.ts';
import type { BulkRun, Job, PackageChange, SecurityInfo } from '../types.ts';
import { toProblem } from './proxmox/source.ts';
import { parseSchedule } from './services/input.ts';
import { Refused } from './services/power.ts';

/**
 * The interface for apps, such as the one for the iPhone. It shares login and services with the pages.
 *
 * It never looks at cookies, only at the header "Authorization". A website in the same browser
 * can therefore do nothing here, and no CSRF token is needed.
 */
export const API_PREFIX = '/api/';
/** Goes up if older apps no longer understand the answers. New fields alone do not count. */
export const API_LEVEL = 1;

const PUBLIC = ['/api/v1/info', '/api/v1/login', '/api/v1/login/code'];
export const isPublic = (routeId: string | null): boolean => routeId !== null && PUBLIC.includes(routeId);

export function bearerToken(request: Request): string | null {
	return /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? null;
}

export const refuse = (status: number, message: string, reason?: string) => Response.json({ message, ...(reason && { reason }) }, { status });

export type Body = Record<string, unknown>;

/** Anything but an object counts as empty, so that the checks after it answer in plain words. */
export async function readBody(request: Request): Promise<Body> {
	const body: unknown = await request.json().catch(() => null);
	return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Body) : {};
}

export const textOf = (body: Body, name: string): string => {
	const value = body[name];
	return typeof value === 'string' ? value : '';
};

/** The checks in input.ts expect a form. Only plain values get through. */
export function toForm(body: Body): FormData {
	const form = new FormData();
	for (const [name, value] of Object.entries(body)) {
		for (const entry of Array.isArray(value) ? value : [value]) {
			if (entry === true) form.append(name, 'on');
			else if (typeof entry === 'string' || typeof entry === 'number') form.append(name, String(entry));
		}
	}
	return form;
}

/** { kind, repeat, weekday, monthday, time, zone, vmids, backup, onError, autoRollback }. `vmids: null` means all, also those to come. */
export const toSchedule = ({ vmids, ...rest }: Body) =>
	parseSchedule(toForm({ ...rest, scope: vmids === null ? 'all' : Array.isArray(vmids) ? 'some' : '', vmid: vmids }));

/** Runs a change. What the app refuses on purpose becomes a message for the user. */
export async function change(work: () => unknown): Promise<Response> {
	try {
		await work();
		return Response.json({});
	} catch (error) {
		if (error instanceof Refused) return refuse(409, error.message);
		return refuse(503, t().services.refused.nothingHappened(toProblem(error).title));
	}
}

/** With everything that would otherwise have to be worked out again in every app */
export const showJob = (job: Job) => ({
	...job,
	name: jobName(job),
	steps: stepsOf(job).map((step) => ({ id: step, label: t().updates.steps[step], state: stepState(job, step) }))
});

export const showBulk = (run: BulkRun | null) => run && { ...run, share: runShare(run) };

/**
 * The app keeps the expert view on the device, like a browser does, and says so with every request.
 * Without it, nothing is looked up on the internet.
 */
export const isExpert = (url: URL): boolean => url.searchParams.get('expert') === '1';

const showChange = (change: PackageChange) => {
	const text = t().security;
	return {
		title: change.title,
		version: change.from === null ? text.isNew(change.to) : `${change.from} → ${change.to}`,
		notes: [
			...(change.packages.length > 1 ? [text.packages(change.packages.join(', '))] : []),
			...(change.foreign ? [text.foreign] : []),
			...(change.packedAgain ? [text.packedAgain(change.packedAgain)] : [])
		],
		holes: (change.holes ?? []).toSorted(byDanger).map(({ id, score, exploited, url }) => ({
			id, url, exploited, ...severity(score), score: score === null ? null : scoreText(score)
		}))
	};
};

/** The holes that an update closes, in the words of the expert view. `host`: the packages of a Proxmox host, not of a container. */
export function showSecurity(info: SecurityInfo | null | undefined, host = false) {
	if (!info) return null;
	const text = t().security;
	const nothing = { exploited: 0, exploitedText: null, notes: [], changes: [], unknown: [], without: [] };
	if (info.state !== 'ready') {
		return { ...nothing, state: info.state, text: { checking: text.checking, outdated: text.oldHelper, failed: `${text.unknown}.` }[info.state] };
	}
	const exploited = closedHoles(info).filter((hole) => hole.exploited).length;
	const unknown = info.changes.filter((change) => change.holes === null);
	const kernel = info.changes.filter((change) => change.kernel);
	return {
		state: info.state,
		text: securityText(info),
		exploited,
		exploitedText: exploited > 0 ? text.exploited(exploited) : null,
		notes: [
			...(info.offline ? [text.offline] : []),
			...(info.app?.silent ? [text.silent] : []),
			...(info.app && info.app.unclear > 0 ? [text.unclear] : []),
			...(info.exploitedKnown ? [] : [text.exploitedUnknown]),
			...(host && unknown.length > 0 ? [text.proxmoxPackages] : []),
			...(kernel.length > 0 ? [`${text.notCounted(kernel.map((change) => change.title).join(', '))} ${host ? text.hostKernel : text.containerKernel}`] : []),
			...(info.missing > 0 ? [text.missing(info.missing)] : [])
		],
		changes: info.changes.filter((change) => change.holes && change.holes.length > 0).map(showChange),
		unknown: unknown.map(showChange),
		without: info.changes.filter((change) => change.holes?.length === 0 && !change.kernel).map(showChange)
	};
}
