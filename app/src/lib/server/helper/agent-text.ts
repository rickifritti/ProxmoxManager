import { show, type Kept } from '../../i18n/kept.ts';
import { recogniser } from '../recognise.ts';

// So nobody has to update the agent for another language, and old logs are translated too.
const line = recogniser('helper', 'log');

/** A part of a log in whole lines, as the agent sends it */
export const translateLog = (text: string): string => text.split('\n').map((one) => show(line(one))).join('\n');

/** The original message of a failed job, to be remembered */
export const detailText: (detail: string) => Kept = recogniser('helper', 'details');
