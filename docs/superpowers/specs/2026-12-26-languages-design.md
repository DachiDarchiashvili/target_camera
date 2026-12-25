# Languages: English and Georgian

## Intent

A shooter uses the app in their own language. They choose it once, on first run, and can change it
later. Someone who wants to add a language can do it by translating one file, without reading the code.

## Goals

- A language screen on first run, before the loading page. Once a language is chosen it is never shown
  again.
- A Language row in Options that switches the whole app immediately.
- English and Georgian.
- Strings files in a widely known format, and a guide for contributors.

## Non-goals

- Following the phone's language automatically.
- Right-to-left layouts.
- Translating raw error messages from Android, the player or the camera.
- Translating the data handed to Biallistics, or README and developer docs.

## Approaches

1. **`i18next` with one JSON file per language** (chosen). The usual format for contributors and
   translation tools, with plurals and placeholders built in. Costs two dependencies (`i18next` and
   `react-i18next`) and a plural-rules polyfill.
2. **Our own typed TypeScript strings files.** No dependencies and the compiler catches missing lines,
   but contributors have to edit code and write plural rules by hand.
3. **Android `strings.xml`.** The platform's own way, but the app's text is in JavaScript, so every
   string would have to cross the native bridge.

## Strings files

- `src/i18n/locales/en.json` is the source. `src/i18n/locales/ka.json` is Georgian.
- Keys are grouped by screen (`connect.savedCamera`, `live.addHit`), with `common.*` for shared words.
- Placeholders are `{{name}}`. Counted text uses i18next's plural keys (`shots_one`, `shots_other`).
- Each file names its language in that language (`"language": { "name": "ქართული" }`).
- `src/i18n/languages.ts` lists the languages. Adding one is one line there plus the new file.
- `src/i18n/index.ts` sets up `i18next`, with English as the fallback for a missing line. It has no
  React dependency, so `src/domain` and `src/camera` can use it.
- Hermes may lack `Intl.PluralRules`, which `i18next` needs for plurals, so the app loads the
  `intl-pluralrules` polyfill **(my call)**.

## What gets translated

- Every visible string and accessibility label on every screen, popup and banner.
- Messages the app writes itself while connecting and watching (connection steps, video lost).
- The Android notification: its title, text, channel name and Stop button are passed from JavaScript.
- Unit words (m, cm, mm) and the click directions. mrad and MOA stay as they are **(my call)**.
- Dates in session names, with month names from the strings file. The name is built when shown, from
  the session's saved time, so old sessions follow the language too **(my call)**.
- Saved target pictures keep the language they were made in.
- Caliber names are not translated. A custom caliber is shown as "7 mm" **(my call)**.

## First run

- Shown after the splash screen and before the loading page, when no language has been saved. Phones
  that already have the app see it once after the update **(my call)**.
- Lists each language under its own name. Tapping one selects it and re-labels the screen; **Continue**
  confirms it, so a mistaken tap costs nothing **(my call)**.
- English is selected to start with.
- The language is saved with the other settings. **Reset setup** keeps it. If settings cannot be read,
  the screen is shown again.

## Options

A **Language** row, showing the current language by its own name, above Recalibrate. It opens a popup
with the same list; choosing one switches at once and closes the popup.

## Fonts

Inter and Space Grotesk have no Georgian letters, so Android substitutes its own Georgian font. If
headings or small labels look wrong on screen, bundle Noto Sans Georgian **(my call)**. Georgian text is
often longer than English: buttons, menu rows and the hit bar must wrap or shrink, never clip.

## Contributor guide

`docs/translating.md`, linked from the README: copy `en.json`, translate the values, add the line in
`languages.ts`, run `npm test`, and check the screens. It explains placeholders, plural keys and which
terms not to translate (mrad, MOA, caliber names).

## Tests

- Every language has every key of `en.json` and no extra ones, with the plural forms its own rules need.
- Placeholders match the English line.
- Every language in the list has its file and name.
- The saved language is kept, and an unknown code is ignored.

## Georgian quality

The Georgian text is written by the builder. A native speaker should check it before release,
especially the shooting terms (group, zero, clicks, windage).

## Canvas

New boards `Language` (first run) and `LiveLanguage` (popup), and a Language row in the Options menu.
Boards stay in English apart from the language names.

## Left to the builder

Key names, how the first-run screen is routed, the popup's internals and the order of the conversion.
