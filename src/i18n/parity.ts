/** Checks a translation's strings file against the English one. */

const PLURAL_KEY = /^(.*)_(zero|one|two|few|many|other)$/;

function flatten(strings: object, prefix = ''): Map<string, string> {
  const lines = new Map<string, string>();
  for (const [key, value] of Object.entries(strings)) {
    if (typeof value === 'object' && value !== null) {
      for (const [inner, line] of flatten(value, `${prefix}${key}.`)) lines.set(inner, line);
    } else {
      lines.set(prefix + key, String(value));
    }
  }
  return lines;
}

const placeholders = (line: string) => (line.match(/\{\{.*?\}\}/g) ?? []).sort().join();

/** What is wrong with `other`, the strings for language `code`; empty when nothing is. */
export function parityProblems(source: object, other: object, code: string): string[] {
  const english = flatten(source);
  const translated = flatten(other);
  const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories;

  // The keys the translation should have, each with the English line it translates.
  const expected = new Map<string, string>();
  const plurals = new Set<string>();
  for (const [key, line] of english) {
    const base = PLURAL_KEY.exec(key)?.[1];
    const fallback = english.get(`${base}_other`);
    if (base === undefined || fallback === undefined) {
      expected.set(key, line);
      continue;
    }
    plurals.add(base);
    for (const category of categories) {
      expected.set(`${base}_${category}`, english.get(`${base}_${category}`) ?? fallback);
    }
  }

  const problems: [key: string, problem: string][] = [];
  for (const [key, line] of expected) {
    const translation = translated.get(key);
    if (translation === undefined) problems.push([key, 'missing']);
    else if (translation.trim() === '') problems.push([key, 'empty']);
    else if (placeholders(translation) !== placeholders(line)) problems.push([key, 'placeholders differ']);
  }
  for (const key of translated.keys()) {
    if (expected.has(key)) continue;
    const base = PLURAL_KEY.exec(key)?.[1];
    const spare = base !== undefined && plurals.has(base);
    problems.push([key, spare ? `not a plural form of ${code}` : 'not in English']);
  }

  return problems.sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, problem]) => `${key}: ${problem}`);
}
