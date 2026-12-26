# Translating Target Camera

Adding a language takes one translated file and two lines of code.

## Add a language

You need the [two-letter code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes) of your
language. The examples use `fr`, French.

1. Copy `src/i18n/locales/en.json` to `src/i18n/locales/fr.json`.
2. Translate the text on the right of each colon. Leave the keys on the left as they are.
   Start with `language.name`, which is your language's name in your language: `"Français"`.
3. Add two lines to `src/i18n/languages.ts`, an import and a list entry:

   ```ts
   import fr from './locales/fr.json';
   ```

   ```ts
   { code: 'fr', strings: fr },
   ```

4. Run `npm ci` once, then `npm test`. It lists every line that needs attention.

The language now appears on the first-run screen and in **Options**.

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
`shots_few` and `shots_many`. If you are not sure when a form is used, look your language up in the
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
