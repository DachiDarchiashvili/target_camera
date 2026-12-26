import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { LANGUAGES } from '../languages';
import en from '../locales/en.json';
import { parityProblems } from '../parity';

const SRC = path.resolve(__dirname, '../..');

/** Text written straight into a screen instead of the strings files. */
const LITERALS = [
  /\b(label|title|subtitle|accessibilityLabel|accessibilityHint|placeholder)="[^"]*[A-Za-z]{2}[^"]*"/g,
  /<Text[^>]*>\s*[A-Za-z]{2}[^<{]*/g,
];

/** The app's own name is the same in every language. */
const APP_NAME = />\s*Target Camera\s*$/;

const literalText = (code: string) =>
  LITERALS.flatMap((pattern) => code.match(pattern) ?? []).filter((found) => !APP_NAME.test(found));

const screens = ['app', 'components'].flatMap((folder) =>
  readdirSync(path.join(SRC, folder), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.tsx'))
    .map((file) => path.join(folder, file)),
);

describe('strings files', () => {
  it.each(LANGUAGES.map(({ code, strings }) => ({ code, strings })))('$code matches English', ({ code, strings }) => {
    expect(parityProblems(en, strings, code)).toEqual([]);
  });
  it('lists each language once', () => {
    const codes = LANGUAGES.map(({ code }) => code);
    expect(codes).toEqual([...new Set(codes)]);
  });
});

describe('screens', () => {
  it('spots text that is not in the strings files', () => {
    expect(literalText('<Button label="Add hit" />')).toHaveLength(1);
    expect(literalText('<Text style={styles.small}>\n  No hits</Text>')).toHaveLength(1);
    expect(literalText("<Button label={t('live.addHit')} />")).toEqual([]);
    expect(literalText('<Text>Target Camera</Text>')).toEqual([]);
  });
  it.each(screens)('%s takes its text from the strings files', (file) => {
    expect(literalText(readFileSync(path.join(SRC, file), 'utf8'))).toEqual([]);
  });
});
