import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { LANGUAGES } from '../languages';
import en from '../locales/en.json';
import { parityProblems } from '../parity';

const SRC = path.resolve(__dirname, '../..');

/** Props and object fields that hold text the user reads or hears. */
const TEXT_NAMES = new Set([
  'label', 'title', 'subtitle', 'text', 'message', 'placeholder', 'accessibilityLabel', 'accessibilityHint',
]);

/** The same in every language. */
const UNTRANSLATED = ['Target Camera', 'mrad', 'MOA'];

const isKey = (text: string) =>
  typeof text.split('.').reduce<any>((strings, part) => strings?.[part], en) === 'string';

const isText = (text: string) =>
  !isKey(text) && /\p{L}{2}/u.test(UNTRANSLATED.reduce((rest, name) => rest.replaceAll(name, ''), text));

/** The strings an expression can come out as. Arguments of calls, such as t('…'), are not among them. */
function stringsIn(node: ts.Node | undefined): string[] {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    return [
      node.head.text,
      ...node.templateSpans.flatMap((span) => [...stringsIn(span.expression), span.literal.text]),
    ];
  }
  if (ts.isConditionalExpression(node)) return [...stringsIn(node.whenTrue), ...stringsIn(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const comparison = /^[=!<>]/.test(node.operatorToken.getText());
    return comparison ? [] : [...stringsIn(node.left), ...stringsIn(node.right)];
  }
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) {
    return stringsIn(node.expression);
  }
  return [];
}

/** Text written straight into a screen instead of the strings files. */
function literalText(code: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) found.push(node.text);
    else if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) found.push(...stringsIn(node));
    else if ((ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) && TEXT_NAMES.has(node.name.getText())) {
      found.push(...stringsIn(node.initializer));
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile('screen.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return found.filter(isText).map((text) => text.trim());
}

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
  it.each([
    `<Button label="Add hit" />`,
    `<Button label='Add hit' />`,
    `<Banner text="Video lost" />`,
    `<Button label={"Add hit"} />`,
    `<Button label={on ? 'Stop' : t('live.resume')} />`,
    '<Button label={`Shot ${n}`} />',
    `<Text style={styles.small}>\n  No hits</Text>`,
    `<Text onPress={() => go()}>No hits</Text>`,
    `<Text>{"No hits"}</Text>`,
    `<Text>{on && 'No hits'}</Text>`,
    `<Text>● Live video</Text>`,
    `<Text>{n} hits</Text>`,
    `<Text>ნახვრეტი</Text>`,
    `<Tabs options={[{ value: 'aim', label: "Set aim" }]} />`,
  ])('spots the text in %s', (code) => expect(literalText(code)).toHaveLength(1));
  it.each([
    `<Button label={t('live.addHit')} variant="primary" />`,
    `<Text style={on ? 'big' : 'small'}>{t('live.shots', { count: n })}</Text>`,
    `<Tabs options={[{ value: 'aim', label: 'sight.setAim' }]} />`,
    '<Text>{`${n} · ${size}`}</Text>',
    `<Text>Target Camera</Text>`,
  ])('accepts %s', (code) => expect(literalText(code)).toEqual([]));
  it.each(screens)('%s takes its text from the strings files', (file) => {
    expect(literalText(readFileSync(path.join(SRC, file), 'utf8'))).toEqual([]);
  });
});
