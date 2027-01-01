# Part 3: All other inputs without files, design

Refers to `SPEC.md`, `DECISIONS.md`, `openapi.yaml` and the designs of Parts 1 and 2, whose modules and boundaries still hold. Only what is new is here. Requirements: `requirements.md`.

## 1. Modules

| Module | New in Part 3 | Never does |
|---|---|---|
| core | 14 handlers in `inputs/`, one file per input (or per family), `INPUT_TYPES`, limits in `format/limits.ts`, rows in `editor/typeChange.ts`, `suggestControl`, `overviewOf`, a locale-aware number reader | Import from web or server |
| server | The same core handlers at answer time, `openapi.yaml` for the new types and fields | Decide a rule |
| web | `kinds.tsx` rows with picture and line, fields for the new controls, Limits fields, ranking by drag and buttons, a calendar, the Answers overview, the split counter | Repeat a rule of core |
| e2e | One journey per family in both modes, axe, the attack tests | Import code from other modules |

No new package is planned. The calendar is a grid built with React and the date functions of the platform. If a package turns out to be needed, it gets an entry in DECISIONS.md with version, licence and reason before it is installed.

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

Decimal values are kept as texts, so no rounding of a binary number happens. Comparison uses a small exact decimal helper in core.

## 3. Values of answers

Answers stay `string | string[]`, so the stores and the contract do not change.

| Input | Stored value |
|---|---|
| phone | digits with an optional leading `+`, without the typed spaces, hyphens, dots and brackets |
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

## 5. Tests

| ID | Covers | Level | What |
|---|---|---|---|
| T-INP-001 | F-INP-01 to 14 | core | For each handler a table of good and bad values gives the same result from `validateAnswer` and from the JSON Schema |
| T-PHN-001, T-URL-001 | F-INP-01, 02 | core, api | Phone and address rules, forbidden schemes, shown as text |
| T-NUM-001, T-NUM-002 | F-INP-03 | core, web | Decimal rules and limits; comma or dot by language; 1,234 is asked about |
| T-YNO-001, T-DRP-001, T-RAT-001, T-AGR-001 | F-INP-04 to 07 | core, web | Only existing values; two options with text; 3 to 10 stars; never ticked in advance, required must be ticked |
| T-SLD-001, T-RSL-001 | F-INP-08, 09 | core, web | Limits and step, lower not above upper, starts empty, number box |
| T-DAT-001, T-DRA-001, T-TIM-001, T-DTM-001 | F-INP-10 to 13 | core, web | Real day (29 February in 2024 and not in 2023), range order, 00:00 to 23:59, offset, earliest and latest, typing beside the calendar |
| T-RNK-001 | F-INP-14 | core, web | Every option once; drag and buttons give the same order |
| T-SUG-001 | F-SUG-01 | core, web | Suggestion by number of options, no change without a tap |
| T-TYP-007 | F-TYP-04 | core, web | Every new row works, a pair outside the table is refused, yes/no needs two options, losses are said first |
| T-LIM-009 | F-LIM-07 | web | The visible counter changes at once and is not live. The live element follows after 800 ms |
| T-LIM-010 | F-LIM-08 | core, web | Limits of the new inputs: hint, refusal of unmeetable ones, drop on a type change |
| T-ADD-004 | F-ADD-03 | web | Every new input has a picture, a name and a line |
| T-OVW-001 | F-OVW-01 | core, web | Overview per question |
| T-CND-012, T-HIS-012, T-IMP-008, T-CSV-007 | F-CND-08 to F-CSV-02 | core | The new inputs in conditions, history words, the JSON file and the CSV |
| T-SEC-010, T-SEC-011 | F-ATK-01 | e2e, api | Extended to the 14 new inputs |
| T-A11Y-001 | NF-A11Y-01 | e2e | axe and keyboard on each new control |

## 6. Carried from the review of Part 2

- `csv.ts` `textOf` names `checkboxes` in shared code. Ranking and range slider are lists too, so it asks the handler (`isList`) instead.
- The message for the schema keyword `pattern` names an email. Phone, address and dates need their own sentences, so the handler gives the message.
- The counter of Part 2 waited 800 ms for both the eye and the screen reader. Part 3 splits it (F-LIM-07).
- `useCommands.ts` gets a fourth kind of command in Part 3 (type suggestion). It is split before that is added.
