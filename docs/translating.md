# Translating Target Camera

Adding a language takes one translated file and two lines of code. You do not need to know how to
program.

## Get ready

1. Install [Node.js](https://nodejs.org/), the version marked LTS. It runs the check at the end.
2. Get a copy of the project. On its GitHub page choose **Code**, then **Download ZIP**, and unpack it.
   If you use Git, clone it instead.
3. Open a terminal in the project folder, the one that contains `package.json`:
   - Windows: open the folder in File Explorer, type `cmd` in the address bar and press Enter.
   - Mac: right-click the folder in Finder and choose **New Terminal at Folder**.
   - Linux: right-click inside the folder and choose **Open in Terminal**.
4. Type this and press Enter. It downloads what the project needs, once, and can take a few minutes:

   ```sh
   npm ci
   ```

Edit the files with a plain text editor such as Notepad, or
[Visual Studio Code](https://code.visualstudio.com/), which also marks mistakes. Do not use Word: it
changes the quotation marks.

## Add a language

You need the [code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes) of your language: two
letters, or three if it has no two-letter one (`fil`, Filipino). The examples use `fr`, French.

1. In the folder `src/i18n/locales`, copy `en.json` and name the copy `fr.json`.
2. Translate the text on the right of each colon. Leave the keys on the left as they are.
   Start with `language.name`, which is your language's name in your language: `"Français"`.
   See [Keep the file readable](#keep-the-file-readable).
3. Open `src/i18n/languages.ts` and add the two lines marked here, without the `// add` notes. The first
   goes under the last `import` line, the second under the last line of the list, before `] as const;`:

   ```ts
   import en from './locales/en.json';
   import ka from './locales/ka.json';
   import fr from './locales/fr.json'; // add

   export const LANGUAGES = [
     { code: 'en', strings: en },
     { code: 'ka', strings: ka },
     { code: 'fr', strings: fr }, // add
   ] as const;
   ```

4. In the terminal, run the check. It lists every line that needs attention:

   ```sh
   npm test
   ```

   Correct the lines and run it again, until it reports no failed tests.

The language now appears on the first-run screen and in **Options**.

To send your work in, open a pull request. If you do not use Git, open an issue on the project's GitHub
page and attach your file.

## Keep the file readable

Each line looks like this:

```json
"addHit": "Add hit",
```

- Keep the straight quotation marks `"` around the key and around the text.
- Keep the comma at the end of the line. The last line before a `}` has none.
- To use a `"` inside the text, write `\"`: `"Tap \"Undo\""`. Your language's own marks, such as « » or
  „ “, need nothing special.

If one of these is wrong, `npm test` cannot read the file and stops with a message like this:

```
Error: expected `,` or `}` at line 11 column 5
  File: …/src/i18n/locales/fr.json
```

Look at that line and the one above it for a missing comma or quotation mark, or a `"` in the text
without its `\`.

## Placeholders

`{{name}}` marks a place the app fills in. Keep each one exactly as it is written, and move it to
wherever your sentence needs it:

```json
"group": "Group {{number}}"
"group": "Groupe {{number}}"
```

## Plurals

Lines that count something have one key for each plural form. English has two, `_one` and `_other`:

```json
"shots_one": "{{count}} shot",
"shots_other": "{{count}} shots"
```

Your language may need others: `_zero`, `_two`, `_few` or `_many`. Add the ones `npm test` reports as
missing, and remove the ones it says are not a plural form of your language. Russian, for example, adds
`shots_few` and `shots_many`. French and Spanish add `_many`, used for numbers like a million, so the
text of `_other` usually fits there too. If you are not sure when a form is used, look your language up in the
[plural rules table](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html).

Keep `{{count}}` in every form, including `_one`.

## What to leave untranslated

- `mrad`, `MOA`, `ONVIF`, `Wi-Fi`, `IP` and `URL`.
- Caliber names such as 6.5 Creedmoor. They are not in the file.
- The app's name, Target Camera.

## Shooting terms

Use the words shooters use in your language, and the same word everywhere:

| English | Meaning |
| --- | --- |
| target | The paper being shot at |
| scope, sight | The aiming device on the rifle. Use a different word from the one for the paper target |
| shot | One firing of the rifle |
| hit | The mark a shot left on the target |
| group | Several shots fired at the same aim point |
| click | One step of the scope's adjustment knob |
| left, right, high, low (`sight.miss…`) | Where the group landed, compared with the aim point |
| `LEFT`, `RIGHT`, `UP`, `DOWN` | Which way to turn the scope. They follow a number: "3 clicks UP" |

## What `npm test` tells you

| Message | What to do |
| --- | --- |
| `live.addHit: missing` | Add the line |
| `live.addHit: empty` | Write its translation |
| `live.addHit: placeholders differ` | Use the same `{{…}}` as the English line |
| `live.addHit: not in English` | Remove the line, or correct its key |
| `live.shots_one: not a plural form of ja` | Remove the line |

The test cannot tell whether a line is still in English, so read the file through once more.

## Check the screens

This step needs an Android phone or emulator. If you cannot do it, say so when you send your work in.

[Run the app](../README.md#run-on-android), choose your language and go through every screen, the menu
and its popups. Look for text that is cut off or too small to read, most of all in:

- **Add hit** and **Undo**, beside the target
- the bar that appears when you tap a hit
- the menu, and the choices in **Hit effects**
- the four steps at the top of the start screen

If something does not fit, use a shorter word.

## Change existing text

Change the line in that language's file and run `npm test`. A new line, or one whose placeholders
change, has to be changed in every file.
