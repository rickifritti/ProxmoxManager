import { AsyncLocalStorage } from 'node:async_hooks';
import { BACKGROUND, setLanguageSource, type Language } from '../i18n/index.ts';

const current = new AsyncLocalStorage<Language>();
setLanguageSource(() => current.getStore() ?? BACKGROUND);

export const withLanguage = <T>(language: Language, run: () => T): T => current.run(language, run);

/** Work that a request has set off goes on in the language of that request. This is for everything that is not for that request. */
export const inBackground = <T>(run: () => T): T => current.run(BACKGROUND, run);
