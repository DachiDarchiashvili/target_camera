// Must come first: i18next looks for Intl.PluralRules, which Hermes may lack.
import 'intl-pluralrules';

import { createInstance } from 'i18next';

import { LANGUAGES, type LanguageCode } from './languages';

const i18n = createInstance();
i18n.init({
  resources: Object.fromEntries(LANGUAGES.map(({ code, strings }) => [code, { translation: strings }])),
  lng: 'en',
  fallbackLng: 'en',
  initAsync: false,
  interpolation: { escapeValue: false },
});

export const t = i18n.t.bind(i18n);

/** Always English, for data that is stored or handed to another app. */
export const english = i18n.getFixedT('en');

export function setLanguage(code: LanguageCode): void {
  i18n.changeLanguage(code);
}

export default i18n;
