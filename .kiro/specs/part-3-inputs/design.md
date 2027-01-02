# Part 3: All other inputs without files, design

Refers to `SPEC.md`, `DECISIONS.md`, `openapi.yaml` and the designs of Parts 1 and 2, whose modules and boundaries still hold. Only what is new is here. Requirements: `requirements.md`.

## 1. Modules

| Module | New in Part 3 | Never does |
|---|---|---|
| core | 15 handlers in `inputs/`, one file per input (or per family), `INPUT_TYPES`, limits in `format/limits.ts`, rows in `editor/typeChange.ts`, `suggestControl`, `overviewOf`, a locale-aware number reader | Import from web or server |
| server | The same core handlers at answer time, `openapi.yaml` for the new types and fields | Decide a rule |
| web | `kinds.tsx` rows with picture and line, fields for the new controls, Limits fields, ranking by drag and buttons, a calendar, the Answers overview, the split counter | Repeat a rule of core |
| e2e | One journey per family in both modes, axe, the attack tests | Import code from other modules |

One package is added for the phone with a country: `libphonenumber-js` 1.13.19 with its `min` metadata, in `packages/core` (D-51). The calendar is a grid built with React and the date functions of the platform. Any other package gets an entry in DECISIONS.md with version, licence and reason before it is installed.

## 2. Format

The format number becomes 3. The step from 2 to 3 only sets `formatVersion: 3`, because every addition is optional and old forms stay valid. A reader of Part 2 refuses a form of format 3 with E_FORMAT_TOO_NEW.

New optional fields of a question, each allowed on its own types only (anything else is refused):

| Field | Types | Rule |
|---|---|---|
| `unit` | number | Text of 1 to 20 characters |
| `min`, `max` | number, slider, range slider | Decimal texts, min not above max |
| `decimals` | number | Whole number from 0 to 10 |
| `step` | slider, range slider | Decimal text above 0, and (max - min) is a whole number of steps |
| `stars` | rating | Whole number from 3 to 10, default 5 |
| `earliest`, `latest` | date, date range (days), time (HH:MM), date and time (moment with offset) | Earliest not after latest |
| `country` | phone, address | Two capital letters of a country the package knows, SG when missing (D-51, D-52). `addressKind` of the first build is still read, does nothing and is not written |

Decimal values are kept as texts, so no rounding of a binary number happens. Comparison uses a small exact decimal helper in core.

## 3. Values of answers

Answers are `string`, `string[]` or, for an address only, an object of fixed parts (D-52). The stores keep an answer as a JSON value, so they do not change, but the type of the answer widens everywhere it is read: stores, CSV, overview, conditions, history, JSON file.

| Input | Stored value |
|---|---|
| phone | international form, a `+` and 7 to 15 digits, without the typed spaces, hyphens, dots and brackets (D-51) |
| address | an object with any of `country`, `lines`, `unit`, `building`, `postalCode`. Empty parts are left out, a postal code of Singapore has no space, and a name outside the five is refused (D-52) |
| url | the text as typed, trimmed |
| number, slider | decimal text with a dot, for example `12.50` |
| range slider | two decimal texts, lower first |
| yesNo | `yes` or `no` |
| dropdown | the option value, as for single choice |
| rating | a whole number as text, `1` to the number of stars |
| agree | `true` when ticked, and no answer otherwise |
| date | `YYYY-MM-DD` |
| date range | two dates, start first |
| time | `HH:MM` |
| datetime | `YYYY-MM-DDTHH:MM` followed by the offset (`+08:00` or `Z`) |
| ranking | every option value exactly once, in order |

The server checks the shape first (text or list of texts), then the handler, then the JSON Schema, as in Part 2. A handler gives `schema`, `oneOfSchema`, `isShape`, `normalise` and `render`, as the existing five do. A schema keyword that cannot say a rule (a real calendar day, a step) is written as a `pattern` plus the same check in the handler, and a test compares the two on a table of values (T-INP-001).

## 4. Decisions to record

- Format 3 and the value table above (D-45).
- Number reading by the browser language: the fill page turns what was typed into the stored text, and asks when the text is doubtful (D-46).
- The CSV guard keeps the quote before a negative number. A spreadsheet then shows `'-5` as text. A number column that should stay numeric is a later choice (D-47).
- A calendar built by hand, with no package (D-48), unless it fails axe or the keyboard tests.
- The phone with a country and libphonenumber-js, which changes the stored phone value and the phone check of D-45 and D-47 (D-51).
- The address as one object built around its country, which widens the type of an answer (D-52).

## 5. Tests

| ID | Covers | Level | What |
|---|---|---|---|
| T-INP-001 | F-INP-01 to 14 | core | For each handler a table of good and bad values gives the same result from `validateAnswer` and from the JSON Schema |
| T-PHN-001, T-URL-001 | F-INP-01, 02 | core, api | Phone and address rules, forbidden schemes, shown as text |
| T-NUM-001, T-NUM-002 | F-INP-03 | core, web | Decimal rules and limits; comma or dot by language; 1,234 is asked about |
| T-YNO-001, T-DRP-001, T-RAT-001, T-AGR-001 | F-INP-04 to 07 | core, web | Only existing values; two options with text; 3 to 10 stars; never ticked in advance, required must be ticked |
| T-SLD-001, T-RSL-001 | F-INP-08, 09 | core, web | Limits and step, "From" not above "To", starts empty, number box |
| T-SLD-003 | F-INP-08 | web | A number from 10,000 on is short above its thumb (10K, 12.5K, 1.5M, 2B), and a number that would lose digits stays whole while it fits |
| T-RSL-003 | F-INP-09 | e2e | The numbers travel with the thumbs, long ones are short until typed into, and the two boxes never cover each other, also at 320 px |
| T-SLD-004 | F-INP-08 | e2e | An unanswered slider shows a dash and says how to answer 0. One tap, Space, Home or an arrow key answers 0, and the response holds 0 |
| T-RSL-004 | F-INP-09 | e2e | An unanswered range slider shows two dashes. One tap on a circle or one key answers 0 to 100 |
| T-SLD-005 | F-INP-08, F-INP-09 | e2e | Both ends of the scale are visible under the line, before and after an answer, at 320 px |
| T-LOK-001 | D-68 | e2e | A phone is one row, and the open country search takes the whole row until a country is chosen |
| T-LOK-002 | D-68 | e2e | The calendar lies over the page, moves nothing, and closes on a press outside it |
| T-LOK-003 | D-68 | e2e | Each mistake is one line of 5 to 12 words, right aligned under its field, on a phone of 390 px |
| T-LOK-004 | D-68 | e2e | Options longer than 30 letters stand one under the other with 8 px between the cards |
| T-DAT-001, T-DRA-001, T-TIM-001, T-DTM-001 | F-INP-10 to 13 | core, web | Real day (29 February in 2024 and not in 2023), range order, 00:00 to 23:59, offset, earliest and latest, typing beside the calendar |
| T-RNK-001 | F-INP-14 | core, web | Every option once; drag and buttons give the same order |
| T-SUG-001 | F-SUG-01 | core, web | Suggestion by number of options, no change without a tap |
| T-TYP-007 | F-TYP-04 | core, web | Every new row works, a pair outside the table is refused, yes/no needs two options, losses are said first |
| T-LIM-009 | F-LIM-07 | web | The visible counter changes at once and is not live. The live element follows after 800 ms |
| T-LIM-010 | F-LIM-08 | core, web | Limits of the new inputs: hint, refusal of unmeetable ones, drop on a type change |
| T-ADD-004 | F-ADD-03 | web | Every new input has a picture, a name and a line |
| T-OVW-001 | F-OVW-01 | core, web | Overview per question |
| T-CND-012, T-HIS-012, T-IMP-008, T-CSV-007 | F-CND-08 to F-CSV-02 | core | The new inputs in conditions, history words, the JSON file and the CSV |
| T-SEC-010, T-SEC-011 | F-ATK-01 | e2e, api | Extended to the 15 new inputs, and for an address an object, a list and a very long text in every part |
| T-PHC-001 | F-INP-15 | core | Example numbers of Singapore, Malaysia, the United Kingdom and the United States are stored in international form. A wrong length is refused. The typed separators are not stored. The same results from `validateAnswer`, the server and the schema pattern `^\+[0-9]{7,15}$` |
| T-PHC-002 | F-INP-15 | core, web | A pasted or typed number with a code sets the country. +1 keeps the chosen country. A change of country with a typed number checks the number again and keeps the text |
| T-PHC-003 | F-INP-15 | web | The country field finds a country by name, ISO code and calling code, shows no flag, works with the keyboard, and the message names the country with its example |
| T-PHC-004 | F-INP-15 | core, web | The start country is set in the editor, is allowed on a phone only, is kept by the JSON file and is said in the history |
| T-ADR-001 | F-INP-16 | core | Both shapes (Singapore and another country): each part missing, a postal code with a space, a too long part, required against not required, an unknown part name, the same results from the server and the schema |
| T-ADR-002 | F-INP-16 | web | One group with a legend, a visible label for each part, each error under its own field, autocomplete tokens and keyboards, parts one under the other at every width |
| T-ADR-003 | F-INP-16 | core | Conditions only "is given", the type change only to the message box with a notice, the CSV column for each part with the guard, the overview counts only |
| T-A11Y-001 | NF-A11Y-01 | e2e | axe and keyboard on each new control |

## 5a. Phone with a country and address

Only what is new. The rules are in `SPEC.md` (Part 3, "Checks" and "Phone and address on the fill page") and in F-INP-15 and F-INP-16 of `requirements.md`.

- The check of a phone is one function in core, used by the page, the server and the JSON Schema test. It parses the typed text with the chosen country and tests the possible length (`isPossiblePhoneNumber`). The `min` metadata holds no example numbers, so the example in the message comes from the package file `examples.mobile.json` (4 KB, about 1.3 KB gzip), which gives 8123 4567 for Singapore (checked with version 1.13.19). If an example is missing for a country the message leaves it out.
- The page never changes what was typed. It keeps the typed text, derives the stored value, and changes only the country field when the text starts with `+` (or holds a country code) and a country is found. With a shared code the chosen country stays when it is one of the countries of the code and the number fits it.
- The country list, its search and its names (`Intl.DisplayNames` of the browser, calling code and ISO code as search words) are one web component shared by the phone, the address and, as its base, the dropdown of F-INP-05. No flag images are used.
- The server has only the stored number, not the country, so it accepts a number that fits any country of its calling code. The page is stricter for a country that shares its code with one that allows other lengths (D-51).
- An address handler checks the country of the answer, each part by its own rule and its own message, and the group (required, or all empty, or complete). Parts have fixed most lengths, and the whole object stays inside the body limit and the 5000 characters of an answer text for its parts together.
- `optionsOf`, conditions and the overview read an address only as given or not given. `csv.ts` asks the handler for the columns of a question, so a question can give more than one column.

## 5b. Mistakes when a field is left (F-QST-09, D-53)

- `unfinishedFields(question)` in `packages/core/src/publish.ts` is the only place that decides what is missing. It returns one entry per field: `label`, `option:<option id>` and `options` (fewer than 2 options), each with its sentence. `unfinished(form)` is built from it, so Publish, the server, the list rows, the marks in the panel and Back agree.
- `Editor.tsx` keeps `visited`, a set of `<question id>:<field>`. A field is added on blur (not when the window loses focus: the field is then still `document.activeElement`), all fields of a question are added when Publish or a blocked Back asks, and when another question is opened. An effect removes entries of questions and options that are gone. The panel shows a mistake when the field is in the core list and in `visited`.
- The sentence stands in a block under the field that exists while the field is empty, with the height of its text given by a hidden `::before` (`data-ghost`). The real sentence (`role="alert"`) is placed over it when the field was left. Nothing moves when it appears.
- Back: the panel asks core and the DOM (a refused limit keeps `aria-invalid` on its field). When something is missing it calls `onBlocked` and opens the Limits section when a limit is refused. The editor marks all fields and moves the focus to the first `[aria-invalid="true"]` (or "Add option" when there are too few options).

| ID | Covers | Level | What |
|---|---|---|---|
| T-QST-015 | F-QST-09 R1 | e2e | Leave an empty question text, then an empty option: the sentence and red edge show at once; the same for a choice of Part 3 (ranking, dropdown) |
| T-QST-016 | F-QST-09 R2, R6 | e2e | A just added question shows no red; only the left field is marked; after a reload nothing is marked |
| T-QST-017 | F-QST-09 R3 | e2e | Typing in a new field marks nothing; a shown mistake goes when the text is right |
| T-QST-018 | F-QST-09 R4, R6 | e2e | Back stays on an unfinished question and focuses the first mistake; Delete works; Undo brings the question back without a message; on a wide screen another row can be chosen and the row of the first one is red |
| T-QST-019 | F-QST-09 R5 | e2e | The draft is saved with mistakes (reload keeps the question), and Publish names the first mistake |
| T-QST-020 | F-QST-09 R7 | e2e | Real mouse clicks on "Add option", "Remove" and "Back to the list" right after leaving an empty field hit; switching the window does not mark |
| T-QST-021 | F-QST-09 R1, R6 | core | `unfinishedFields` names each field with its sentence, and `unfinished` agrees with it |
| T-QST-022 | F-QST-09 R1 to R4 | web | The panel marks on blur only, not while typing, and Back is refused with a refused limit or a missing text |

## 6. Carried from the review of Part 2

- `csv.ts` `textOf` names `checkboxes` in shared code. Ranking and range slider are lists too, so it asks the handler (`isList`) instead.
- The message for the schema keyword `pattern` names an email. Phone, address and dates need their own sentences, so the handler gives the message.
- The counter of Part 2 waited 800 ms for both the eye and the screen reader. Part 3 splits it (F-LIM-07).
- `useCommands.ts` gets a fourth kind of command in Part 3 (type suggestion). It is split before that is added.
