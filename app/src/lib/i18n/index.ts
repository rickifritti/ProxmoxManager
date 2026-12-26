import de from './de/index.ts';
import en from './en/index.ts';

/** German is the reference: every other language needs exactly the same texts. */
export type Texts = typeof de.texts;

export interface LanguageInfo {
	/** In the language itself */
	name: string;
	/** For numbers, dates, sorting and lists */
	locale: string;
	/** How a short date names the month: "24.12." or "24 Dec" */
	month: 'numeric' | 'short';
	texts: Texts;
}

/** The only list of languages. To add one: copy the folder en, translate it and enter it here. */
export const languages = { de, en } satisfies Record<string, LanguageInfo>;
export type Language = keyof typeof languages;

/** For browsers that want none of the languages above */
export const FALLBACK: Language = 'en';
/** For everything without a page. Messages to the phone have their own setting, this is only its value from before v1.1.0. */
export const BACKGROUND: Language = 'de';

export const languageList = Object.entries(languages).map(([id, { name }]) => ({ id: id as Language, name }));

/** The value comes from a cookie or a browser, so it can be anything. "en-US" is "en", unless there is a language "en-US". */
export function toLanguage(value: string | null | undefined): Language | null {
	const wanted = value?.trim().toLowerCase();
	if (!wanted) return null;
	const find = (tag: string) => languageList.find(({ id }) => id.toLowerCase() === tag)?.id;
	return find(wanted) ?? find(wanted.split('-')[0]!) ?? null;
}

/** What was chosen on this device, otherwise the first language of the browser that the app speaks. */
export function pickLanguage(chosen: string | undefined, acceptLanguage: string | null): Language {
	const accepted = (acceptLanguage ?? '')
		.split(',')
		.map((entry) => {
			const [tag = '', ...options] = entry.split(';');
			const weight = options.map((option) => /^\s*q=([\d.]+)\s*$/.exec(option)?.[1]).find(Boolean);
			return { tag, weight: weight === undefined ? 1 : Number(weight) };
		})
		.filter(({ weight }) => weight > 0)
		.sort((a, b) => b.weight - a.weight);
	for (const tag of [chosen, ...accepted.map((entry) => entry.tag)]) {
		const language = toLanguage(tag);
		if (language) return language;
	}
	return FALLBACK;
}

let source = (): Language =>
	typeof document === 'undefined' ? BACKGROUND : (toLanguage(document.documentElement.lang) ?? FALLBACK);
/** Only for the server, where every request can have its own language. See server/language.ts. */
export const setLanguageSource = (next: () => Language) => void (source = next);

export const language = (): Language => source();
const info = (): LanguageInfo => languages[source()];
/** The texts of the current language. Call it when a text is needed, never once at the top of a module: on the server that would fix the language for everyone. */
export const t = (): Texts => info().texts;
export const locale = (): string => info().locale;
/** Day and month of a short date */
export const dayMonth = () => ({ day: 'numeric', month: info().month }) as const;
/** "a, b and c" */
export const listed = (names: string[]): string => new Intl.ListFormat(locale()).format(names);
