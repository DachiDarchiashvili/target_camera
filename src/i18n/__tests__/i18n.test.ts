import { describe, expect, it } from 'vitest';

import i18n, { setLanguage, t } from '../index';
import { isLanguage, languageName } from '../languages';
import { parityProblems } from '../parity';

describe('strings', () => {
  it('starts in English', () => expect(t('language.name')).toBe('English'));
  it('switches', () => {
    setLanguage('ka');
    expect(t('language.name')).toBe('ქართული');
    setLanguage('en');
    expect(i18n.language).toBe('en');
  });
});

describe('languages', () => {
  it('knows its languages', () => {
    expect(isLanguage('ka')).toBe(true);
    expect(isLanguage('xx')).toBe(false);
    expect(isLanguage(undefined)).toBe(false);
  });
  it('names each language in itself', () => {
    expect(languageName('en')).toBe('English');
    expect(languageName('ka')).toBe('ქართული');
  });
});

describe('parityProblems', () => {
  it('reports missing, extra and mismatched lines', () => {
    const source = { a: 'Hi {{name}}', n_one: '{{count}} shot', n_other: '{{count}} shots' };
    expect(parityProblems(source, { a: 'x', b: 'y', n_other: '{{count}}' }, 'ka')).toEqual([
      'a: placeholders differ', 'b: not in English', 'n_one: missing',
    ]);
  });
  it('reports an empty translation', () => {
    expect(parityProblems({ a: 'Hi', b: 'Bye' }, { a: '', b: '  ' }, 'ka')).toEqual(['a: empty', 'b: empty']);
  });
  it('follows nested keys', () => {
    expect(parityProblems({ live: { addHit: 'Add' } }, { live: {} }, 'ka')).toEqual(['live.addHit: missing']);
  });
  it('asks for the plural forms the language needs', () => {
    const source = { n_one: '{{count}} shot', n_other: '{{count}} shots' };
    const form = '{{count}}';
    expect(parityProblems(source, { n_one: form, n_other: form }, 'ru')).toEqual([
      'n_few: missing', 'n_many: missing',
    ]);
    expect(parityProblems(source, { n_other: form }, 'ja')).toEqual([]);
    expect(parityProblems(source, { n_one: form, n_other: form }, 'ja')).toEqual([
      'n_one: not a plural form of ja',
    ]);
  });
  it('treats a lone suffix-like key as an ordinary line', () => {
    expect(parityProblems({ step_one: 'First' }, { step_one: 'x' }, 'ja')).toEqual([]);
  });
});
