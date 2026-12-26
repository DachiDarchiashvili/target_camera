import en from './locales/en.json';
import ka from './locales/ka.json';

/** Every language the app offers. A new one is its strings file, its import above and its line here. */
export const LANGUAGES = [
  { code: 'en', strings: en },
  { code: 'ka', strings: ka },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export function isLanguage(value: unknown): value is LanguageCode {
  return LANGUAGES.some(({ code }) => code === value);
}

/** The language's name, written in that language. */
export function languageName(code: LanguageCode): string {
  return LANGUAGES.find((language) => language.code === code)!.strings.language.name;
}
