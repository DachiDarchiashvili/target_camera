# Languages (English and Georgian) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Choose a language on first run or in Options, with English and Georgian, and make adding a language one translated file.

**Architecture:** `i18next` with one JSON file per language under `src/i18n`, free of React so `domain` and `camera` can use it. Screens read text through `react-i18next`. The chosen language is one more saved setting.

**Tech Stack:** Expo SDK 58, TypeScript, `i18next`, `react-i18next`, `intl-pluralrules`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-26-languages-design.md`

## Global Constraints

- Read https://docs.expo.dev/versions/v58.0.0/ before using an Expo API.
- Android only. `StyleSheet.create` for styles; `Pressable` with `android_ripple`.
- `src/domain`, `src/camera`, `src/i18n/index.ts` have no React dependency.
- English text is unchanged by the move into `en.json`, so existing tests keep their expectations.
- mrad, MOA and caliber names are never translated. A custom caliber is shown as "7 mm".
- Raw error messages from Android, the player or the camera stay as they are.
- **Do not run anything on the emulator or a device** until the owner asks. Verify with `npm test`, `npm run typecheck`, `npm run lint`, and a Gradle build for native changes.
- Work on `main`; do not push.

## Review Focus

- A saved language code the app no longer has: ignored, and the first-run screen shows.
- Switching language in Options while Sight, Sessions or the live view stay mounted underneath: every one of them re-labels.
- Switching while watching: the notification changes too, without restarting detection.
- Plurals on the phone (Hermes), not only in Node: "1 shot", "2 shots".
- Longer Georgian text in the menu rows, hit bar, quick buttons and segmented controls: wraps or shrinks, never clips.

---

### Task 1: Strings core

**Files:**
- Create: `src/i18n/index.ts`, `src/i18n/languages.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/ka.json`, `src/i18n/parity.ts`
- Test: `src/i18n/__tests__/i18n.test.ts`
- Modify: `package.json`

**Interfaces:**
- Produces: `LANGUAGES: readonly { code: LanguageCode; strings: object }[]`, `type LanguageCode = 'en' | 'ka'`, `isLanguage(v: unknown): v is LanguageCode`, `languageName(code): string`; `i18n` (initialised instance, default export of `src/i18n`), `t = i18n.t.bind(i18n)`, `setLanguage(code: LanguageCode): void`; `parityProblems(source: object, other: object, code: string): string[]`.

- [ ] **Step 1:** Install `i18next`, `react-i18next`, `intl-pluralrules` with `npm install`.
- [ ] **Step 2:** Write failing tests:

```ts
it('starts in English', () => expect(t('language.name')).toBe('English'));
it('switches', () => { setLanguage('ka'); expect(t('language.name')).toBe('ქართული'); setLanguage('en'); });
it('knows its languages', () => { expect(isLanguage('ka')).toBe(true); expect(isLanguage('xx')).toBe(false); });
it('reports missing, extra and mismatched lines', () => {
  const source = { a: 'Hi {{name}}', n_one: '{{count}} shot', n_other: '{{count}} shots' };
  expect(parityProblems(source, { a: 'x', b: 'y', n_other: '{{count}}' }, 'ka')).toEqual([
    'a: placeholders differ', 'b: not in English', 'n_one: missing',
  ]);
});
```

- [ ] **Step 3:** Implement. `index.ts` imports `intl-pluralrules` first, initialises synchronously (`initAsync: false`, `fallbackLng: 'en'`, `interpolation.escapeValue: false`). The plural forms a language needs come from `new Intl.PluralRules(code).resolvedOptions().pluralCategories`; results are sorted by key.
- [ ] **Step 4:** `npm test`, `npm run typecheck`: pass.
- [ ] **Step 5:** Commit `feat: add strings files and i18next`.

### Task 2: Language setting, first-run screen and Options row

**Files:**
- Create: `src/app/language.tsx`, `src/components/LanguageList.tsx`
- Modify: `src/store/reducer.ts`, `src/domain/saved.ts`, `src/store/AppStore.tsx`, `src/app/index.tsx`, `src/components/live/LiveMenu.tsx`, `LivePopups.tsx`, `Icon.tsx`, `src/domain/liveLayers.ts`, both locale files
- Test: `src/store/__tests__/reducer.test.ts`, `src/domain/__tests__/saved.test.ts`

**Interfaces:**
- Produces: `AppState.language: LanguageCode | null` (null until chosen); action `{ type: 'languageSet'; language: LanguageCode }`; `LanguageList({ value, onChange })`; popup name `'language'`.
- Boards: `Language`, `LiveLanguage`, `LiveOptions`.

- [ ] **Step 1:** Failing tests: initial `language` is null; `languageSet` stores it; `setupReset` keeps it; settings round-trip it; `parseSettings('{"version":1,"language":"xx"}')` is `{}`.
- [ ] **Step 2:** Implement reducer and saved settings; `AppStore` saves `language` and calls `setLanguage(state.language ?? 'en')` when it changes.
- [ ] **Step 3:** First run: `index.tsx` default export redirects to `/language` while `language` is null, and only otherwise renders the start screen component, so no camera connection starts behind the selector. The selector keeps the tapped language locally, previews it with `setLanguage`, and **Continue** dispatches `languageSet` and replaces to `/`.
- [ ] **Step 4:** Options: a "Language" row above Recalibrate with the current language's own name; its popup is `LanguageList`; choosing dispatches and closes. Extend `liveLayers` and its test so closing returns to Options.
- [ ] **Step 5:** `npm test`, `typecheck`, `lint`: pass. Commit `feat: choose a language on first run and in Options`.

### Task 3: Live view, Sight and shared components

**Files:**
- Modify: `src/app/live.tsx`, `src/app/sight.tsx`, `src/components/**` (live components, Zoomable, ImageViewer, ScopeClick, popups, sheets, headers, notices), `src/domain/sightText.ts`, both locale files
- Test: existing tests

**Interfaces:**
- Consumes: `t`, `useTranslation()`.
- Produces: key groups `common.*`, `live.*`, `menu.*`, `sight.*`, `zoom.*`, `units.*`.

- [ ] **Step 1:** Move every visible string and accessibility label into `en.json`. Counted text uses `_one`/`_other` keys with `{{count}}`. Components call `useTranslation()` so they re-render on a switch; text in module constants moves into render or a function.
- [ ] **Step 2:** Click directions stay `'LEFT' | 'RIGHT' | 'UP' | 'DOWN'` in `sight.ts`; translate them where shown. Unit words m, cm, mm come from `units.*`.
- [ ] **Step 3:** Georgian room: rows, buttons, hit bar, quick buttons and segmented controls must let text wrap or use `numberOfLines` with `adjustsFontSizeToFit`; no fixed heights around text (`minHeight` only).
- [ ] **Step 4:** `npm test`, `typecheck`, `lint`: pass with unchanged English expectations. Commit `refactor: move live view and sight text into strings`.

### Task 4: Start, calibration and sessions

**Files:**
- Modify: `src/app/index.tsx`, `src/app/calibrate/*.tsx`, `src/app/sessions.tsx`, `src/domain/session.ts`, `src/domain/calibers.ts`, both locale files
- Test: `src/domain/__tests__/session.test.ts`

**Interfaces:**
- Produces: `sessionTitle(s: SessionRecord): string`: date from an id `session-<ms>` in the current language, otherwise the stored `label`; "Today · …" for `current`. Key groups `connect.*`, `calibrate.*`, `sessions.*`, `months.*`.

- [ ] **Step 1:** Failing tests: `sessionTitle` for an id of 17 Dec at 200 m gives "17 Dec · 200 m" in English and uses `months.11` of the current language; an unknown id gives its label. `caliberName('custom', 7)` is "7 mm".
- [ ] **Step 2:** Implement, and use `sessionTitle` wherever `label` is shown or shared.
- [ ] **Step 3:** Move the screens' strings as in Task 3.
- [ ] **Step 4:** `npm test`, `typecheck`, `lint`: pass. Commit `refactor: move setup and session text into strings`.

### Task 5: Connection messages and the notification

**Files:**
- Modify: `src/camera/connector.ts`, `simulated.ts`, `create.ts`, `httpTransport.ts`, `src/onvif/stream.ts`, `src/store/WatchProvider.tsx`, `src/native/watching.ts`, `src/native/cameraNative.ts`, `modules/camera-native/android/src/main/java/expo/modules/cameranative/CameraNativeModule.kt`, `WatchService.kt`, both locale files
- Test: existing camera tests

**Interfaces:**
- Produces: `showWatching(title, text, channelName, stopLabel)` from JavaScript to `WatchService.show`; key groups `camera.*`, `watching.*`.

- [ ] **Step 1:** Messages the app writes are translated with `t` where they are emitted or thrown. Names of hosts and users are placeholders.
- [ ] **Step 2:** The notification's four texts come from JavaScript; `WatchProvider`'s effect depends on them, so a switch updates the notification without restarting detection.
- [ ] **Step 3:** `npm test`, `typecheck`, `lint`, and `cd android && ./gradlew :app:assembleDebug -q` (`ANDROID_HOME`, `JAVA_HOME` as in the project memory): pass.
- [ ] **Step 4:** Commit `feat: translate connection messages and the notification`.

### Task 6: Georgian, completeness check and guide

**Files:**
- Modify: `src/i18n/locales/ka.json`, `README.md`, `docs/requirements.md`
- Create: `docs/translating.md`
- Test: `src/i18n/__tests__/locales.test.ts`

**Interfaces:**
- Consumes: `parityProblems`, `LANGUAGES`.

- [ ] **Step 1:** Failing tests: for every language `parityProblems(en, strings, code)` is `[]`; and no file under `src/app` or `src/components` holds literal user text, meaning no match for `(label|title|subtitle|accessibilityLabel|accessibilityHint|placeholder)="[^"]*[A-Za-z]{2}` or `<Text[^>]*>\s*[A-Za-z]{2}`.
- [ ] **Step 2:** Translate all of `ka.json`, with consistent shooting terms (group, zero, clicks, windage, elevation).
- [ ] **Step 3:** Write `docs/translating.md`: copy `en.json`; translate values only; add the line in `languages.ts`; placeholders; plural keys; what stays untranslated; `npm test`; check the screens for clipped text. Link it from `README.md`. Add the language choice to `docs/requirements.md`.
- [ ] **Step 4:** `npm test`, `typecheck`, `lint`: pass. Commit `feat: add Georgian and a translation guide`.
