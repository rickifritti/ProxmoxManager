import { keep, keepProblem, show, showProblem, type Kept, type KeptProblem } from '../../i18n/kept.ts';
import { t, type Texts } from '../../i18n/index.ts';
import type { HelperJob, Problem } from '../../types.ts';
import { detailText } from '../helper/agent-text.ts';
import { sourceProblem, type SourceTrouble } from '../helper/package-sources.ts';
import { HelperError } from '../helper/source.ts';

/** The helper tried to repair it, but the service still does not work. */
export const leavesServiceDown = (job: Pick<HelperJob, 'error'>): boolean =>
	job.error === 'rolled_back_down' || job.error === 'auto_rollback_failed';
export const wasUndone = (job: Pick<HelperJob, 'error'>): boolean => job.error === 'rolled_back' || leavesServiceDown(job);

type HelperTexts = Texts['helper'];
/** The helper may be newer than the app and have codes that are not in the texts. */
const isKnown = <K extends 'codes' | 'noRollback'>(list: K, code: string | null | undefined): code is keyof HelperTexts[K] & string =>
	typeof code === 'string' && Object.hasOwn(t().helper[list], code);

const textOf = (code: string | null | undefined) => ({ helper }: Texts) => (isKnown('codes', code) ? helper.codes[code] : helper.other);
function textOfJob({ type, error }: HelperJob): (texts: Texts) => { title: string; hint: string } {
	if (type === 'rollback' && error === 'interrupted') return ({ helper }) => helper.rollbackInterrupted;
	if (type === 'rollback' && error === 'not_answering') return ({ helper }) => helper.rollbackNotAnswering;
	if (type === 'cleanup' && error === 'interrupted') return ({ helper }) => helper.cleanupInterrupted;
	return textOf(error);
}

/** Everything is done, only a package source was left out. */
export const leftSourceOut = (job: Pick<HelperJob, 'error'>): boolean => job.error === 'sources_failed';

/** Why a job did not end well, to be remembered. `trouble` is what its log says about the package sources. */
export function jobProblem(job: HelperJob, trouble?: SourceTrouble): KeptProblem | null {
	if (!job.error) return null;
	const better = trouble && leftSourceOut(job) ? sourceProblem(trouble, detailText(job.detail ?? job.error)) : null;
	if (better) return better;
	const text = textOfJob(job);
	const problem = keepProblem(text, detailText(job.detail ?? job.error));
	const why = job.noRollback;
	return isKnown('noRollback', why) ? { ...problem, hint: keep((texts) => texts.helper.both(text(texts).hint, texts.helper.noRollback[why])) } : problem;
}

/** Why the helper could not be asked or has refused, to be remembered */
export function helperProblem(error: unknown): KeptProblem {
	if (!(error instanceof HelperError)) {
		console.error(error);
		return keepProblem(({ helper }) => helper.other, keep((texts) => texts.messages.internal));
	}
	const { kind, code, message, sent } = error;
	if (kind === 'refused') return keepProblem(textOf(code), message);
	const problem = keepProblem(({ helper }) => (kind === 'other' ? helper.other : helper.kinds[kind]), message);
	return sent ? { ...problem, hint: keep((texts) => texts.helper.maybeSent) } : problem;
}

export function explainJob(job: HelperJob): Problem | null {
	const problem = jobProblem(job);
	return problem && showProblem(problem);
}
export const explainHelperError = (error: unknown): Problem => showProblem(helperProblem(error));

/** For a place with a single sentence */
export const asSentence = (title: Kept): string => `${show(title)}.`;
