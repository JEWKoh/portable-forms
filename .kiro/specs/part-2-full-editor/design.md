# Part 2: Full editor, design

Refers to `SPEC.md`, `DECISIONS.md` (D-nn), `openapi.yaml` and the design of Part 1 (`.kiro/specs/part-1-start-to-end/design.md`), whose modules, trust boundaries and store contract still hold. Only what changes is written here. Requirements: `requirements.md`. Batches: `tasks.md`.

## 1. Modules and boundaries

| Module | New in Part 2 | Never does |
|---|---|---|
| core | `format` v2 and migration 1 to 2, section commands, `moveItem`, `possiblePlaces`, `changeType`, `copyForm`, `history/` (entry, record, describe, diff, retention, restore), `answerGate`, `exportForm`, `parseImport`, `answersToCsv`, store collection `history`, seeded form generator for tests | Read a clock, make a random id by itself (the caller gives `now` and an id function), do input or output |
| server | History routes, history recording after form writes, answer gate in the answer route, migration 0002 for PostgreSQL and MongoDB | Decide a rule (it calls core) |
| web | `formpage/`, split editor, sections, move and drag UI, type change UI, history screens, import and export, copy, QR view, CSV download, inert rule | Import from `formpage/` anything but core and React (test T-PRV-003) |
| e2e | Journeys J-11 to J-17 and the focus loop | Import code from other modules except types |

The one new package is `uqr` (D-27), used in web only. Core has no new package.

## 2. Format version 2 (D-22)

`FORMAT_VERSION` becomes 2. The step from 1 to 2 only sets `formatVersion: 2`, because every addition is optional. A form of format 1 is a valid form of format 2. Steps 0 to 1 to 2 run in order on read (D-03).

```json
{
  "formatVersion": 2,
  "id": "form-aaaa-0001",
  "title": "Event feedback",
  "closesAt": "2028-03-01T17:00:00.000Z",
  "maxAnswers": 200,
  "root": "root-aaaa-0001",
  "items": {
    "root-aaaa-0001": { "id": "root-aaaa-0001", "kind": "container", "children": ["sect-aaaa-0001", "q-aaaa-0003"] },
    "sect-aaaa-0001": { "id": "sect-aaaa-0001", "kind": "container", "title": "About you", "children": ["q-aaaa-0001"] },
    "q-aaaa-0001": { "id": "q-aaaa-0001", "kind": "question", "type": "checkboxes", "label": "Days", "required": false, "dataName": "days", "minChoices": 1, "maxChoices": 2, "options": [] }
  }
}
```

| Field | Rule |
|---|---|
| `closesAt` (form) | Optional. ISO 8601 UTC text with a `Z`, between 2000-01-01 and 2100-01-01. Not part of the copy inside a version: it belongs to the live form like `status` (D-32). |
| `maxAnswers` (form) | Optional whole number from 1 to 10,000. Live form only, like `closesAt`. |
| `title` (container) | Optional text of 1 to 200 characters. Only on a section. The root has none. |
| `minChoices`, `maxChoices` (question) | Optional whole numbers on a `checkboxes` question only, from 1 to the number of options, min not above max. Part of the version, so the answer schema carries them (`minItems`, `maxItems`). |

Container rules, in `validateForm`:

- The root is a container that holds sections and questions. A section is a container that is a child of the root and holds questions only. A container inside a section is refused with the path of the section and the rule `nested`.
- At most 50 sections (`MAX_SECTIONS`). More gives E_LIMIT, like more than 100 questions. The 100 questions count all questions, in the root and in sections.
- Every item key and every child matches `ID_PATTERN`, and `ID_PATTERN` refuses a leading `__` (NF-SEC-10, review finding in `previous-review.md`).
- A section holds at most 100 children (as the root did).
- The order of reading is the root list with each section expanded in place. `orderedQuestionIds` gives it, and conditions use it, so a condition may point to a question in an earlier section.
- The open or closed state of a section is not in the form (F-SEC-03).

The copy of the form inside a version and in a public reply may have format 1 or 2. Readers run `parseForm` on it, so it is converted on read and a version that was frozen under format 1 needs no migration of stored data. The answer schema of an old version is not regenerated.

## 3. Moving (D-23)

```ts
type Place = { containerId: string; index: number };
moveItem(form, id, place): Result<Form>
possiblePlaces(form, id): Place[]
```

- `index` counts positions in the target list after the item has been taken out of it (`0` to `children.length`). So a move inside one list, to index `i`, gives the item the position `i` in the result, as `moveQuestion` did.
- `moveItem` changes at most two containers (the old and the new parent). Items that did not change stay the same objects.
- A question may go to the root or to any section. A section may go to the root only. A place in the item itself is refused with E_VALIDATION.
- A move that would leave the item where it is returns the same form.
- A move is never refused for a condition. `findProblems` reports what now points to a later question.
- `possiblePlaces(form, id)` returns every place that `moveItem` accepts and that changes the form, in reading order. The UI lights exactly these. A test asserts that `moveItem` accepts each place and refuses each place that is not listed, for a set of generated forms.
- `moveQuestion(form, id, toIndex)` stays as a one-line call of `moveItem` in the same container. Up and down use `moveItem` with the neighbouring place from `possiblePlaces`, so they cross section borders.

Pick-up and place and drag and drop both call `possiblePlaces` when they start and `moveItem` when they end. Drag uses pointer events with a small movement threshold, so a tap is still a tap. The shrunken list (short rows) is a CSS class (`shrunk`) on the list while a question is picked with Move. While a question is dragged the list has the class `dragging` instead: the rows keep their size, the places are thin lines between the rows, a section without questions keeps a field of 2.75 rem to drop into, the sections do not open, and the bars "Choose a place" and "Moved" are fixed over the lower edge of the screen, so nothing on the page moves (F-MOV-04 R8). A drop counts for a place up to 64 px above or below it and 30 px beside it, and a place that is not drawn has no width and never counts. The Undo button after a move calls the existing undo of the editor (`editor/history.ts`), which restores the form as it was before the move.

## 4. Sections: commands

`addSection(form, { id?, title?, afterId? }, ids)`, `renameSection(form, id, title)`, `deleteSection(form, id, { withQuestions })`. `deleteSection` without questions moves the children into the root at the place of the section, then removes the section. With questions it removes the children like `deleteQuestion`. Both keep the count limits. The editor asks before "with questions" and names the number. All are pure functions like the commands of Part 1.

## 5. Type change (D-24)

One table in `packages/core/src/editor/typeChange.ts`:

| From | To | Loses |
|---|---|---|
| radio | checkboxes | nothing |
| checkboxes | radio | `minChoices`, `maxChoices` when set |
| shortText | longText | nothing |
| longText | shortText | the longer text limit: 500 characters instead of 5000 (`textLimit`) |
| email | shortText | the check that the answer looks like an email address (`emailCheck`) |

```ts
possibleTypes(form, id): InputType[]
typeChangeLosses(form, id, to): Result<Loss[]>          // nothing is changed
changeType(form, id, to, { confirmed: boolean }): Result<{ form: Form; losses: Loss[] }>
type Loss =
  | { kind: 'choiceLimits'; min?: number; max?: number }
  | { kind: 'textLimit'; from: number; to: number }
  | { kind: 'emailCheck' }
```

- `changeType` refuses a pair that is not in the table with E_VALIDATION (`rule: 'type-change'`). It refuses a change with losses unless `confirmed` is true, with E_VALIDATION (`rule: 'confirm'`). The editor first calls `typeChangeLosses` and asks in words.
- The id, label, help, required, data name, options, condition and place stay. The frozen data name stays (D-21). The option values stay.
- The text limits are those of the input handlers (short text 500, message box 5000, email 254). A loss is a rule that no longer protects future answers, so it is said before, even when it is not a setting of the question.
- Answers already stored keep their version. A data name can hold a text in one version and a list in another after radio to checkboxes. The responses page and the CSV read each answer with its own version, so both show the right text (T-CSV-005).
- Part 3 adds rows. The table is data, and a test checks that every row names existing input types and that no row has equal ends.

## 6. History (D-25)

### Model

```ts
interface HistoryEntry {
  id: string;            // client-made, ID_PATTERN
  formId: string;
  kind: 'edit' | 'publish' | 'restore' | 'create' | 'copy' | 'import';
  startedAt: string;     // ISO, first change of the entry
  at: string;            // ISO, last change of the entry
  summary: string[];     // words, already made: ["2 questions added", "1 moved"]
  version?: number;      // publish
  restoredFrom?: string; // restore: the entry id
  closed: boolean;       // true for every kind but an edit that is still open
  form: Form;            // snapshot: the form as saved, without publishedVersion and frozenNames
}
```

Store: collection `history`, record id = entry id, `formId` set, so `list('history', { formId })` gives the newest first like versions. An edit entry is replaced with `store.replace` (revision check), the others are created.

### Pure functions in `packages/core/src/history/`

| Function | Job |
|---|---|
| `snapshotOf(form)` | The form as saved, without `publishedVersion` and `frozenNames`. It keeps `closesAt` and `maxAnswers`, and stays a valid form, so `parseForm` reads it. |
| `describeChanges(before, after)` | The words: counts of questions and sections added, removed, moved, changed, and the named form settings. Order and wording are fixed by a table (T-HIS-001). |
| `diffForms(before, after)` | `{ added, removed, changed, moved }`, each item with id, label or title, and for a change the names of the fields (`label`, `help`, `required`, `options`, `condition`, `type`, `limits`, `title`). Used for the summary and for compare. |
| `nextEntry({ latest, form, now, kind, ids })` | Decides: `{ action: 'create', entry }` or `{ action: 'replace', entry }`. Coalesces when `latest` is an open edit and `now - latest.at < 10 minutes`. The summary of a replaced entry is made against the snapshot of the entry before it, which the caller passes as `previous`. |
| `entriesToDelete(entries)` | The ids to delete: every entry beyond the 50 newest of those that are not publish entries. Publish entries are never deleted. |
| `restoreForm(current, snapshot)` | A new draft form (F-RST-02) and the list of names that the restore changed. |

`now` and `ids` are arguments: core reads no clock and makes no random id by itself. The window is 10 minutes (`COALESCE_MS = 600000`), the number of other entries kept is 50 (`KEEP_OTHER = 50`).

### Recording, in one function for both backends

`recordHistory(store, formId, form, kind, { now, ids, ... })` in core does: list the newest two entries of the form, call `nextEntry`, `create` or `replace`, then `entriesToDelete` on a page of entries and delete. The server routes and the device backend both call it after the form write has succeeded:

| Moment | Call |
|---|---|
| `POST /api/forms` (created, copied, imported) | kind `create`, `copy` or `import` |
| `PUT /api/forms/{id}` | kind `edit` |
| `POST /api/forms/{id}/publish` | kind `publish` with the version number |
| `POST /api/forms/{id}/history/{entryId}/restore` | kind `restore` with `restoredFrom` |
| close, `DELETE` | Close changes only the status, which a restore ignores, so it is not recorded. Delete removes the history. |

The form is written first. `recordHistory` is awaited, and an error in it is caught in the route and counted (a fixed log line with the route pattern and no content), so the save of the designer stands (F-HIS-01 R5). T-HIS-009 lets `create('history', ...)` fail once and expects the save to stay.

Retention needs no background job: it runs inside `recordHistory`. The store returns whole records, so the snapshots travel with the list inside the server. That is bounded by NF-SEC-09 (at most the published entries and 50 more). The list response to the client drops the snapshots.

### Routes

| Method | Path | Caller | Response | Errors |
|---|---|---|---|---|
| GET | `/api/forms/{id}/history` | designer | page of `HistorySummary` (no snapshot) | E_NOT_FOUND |
| GET | `/api/forms/{id}/history/{entryId}` | designer | `HistoryEntry` with `form` | E_NOT_FOUND, E_FORMAT_TOO_NEW |
| POST | `/api/forms/{id}/history/{entryId}/restore` | designer | `Form` (200), `If-Match` required | E_NOT_FOUND, E_CONFLICT, E_PRECONDITION_REQUIRED, E_VALIDATION, E_FORMAT_TOO_NEW |

Compare has no route: the client reads two entries (or one entry and the form) and calls `diffForms`. Snapshots are read through `parseForm`, so an old one is converted and a newer one is refused.

### Migration 0002 (D-26)

- PostgreSQL `migrations/postgres/0002-create-history.sql`: table `pf_history` with the same columns and the same index as `pf_answers` (`id text collate "C" primary key`, `form_id`, `revision`, `created_seq bigint generated always as identity unique`, `created_at`, `doc jsonb`), index `(form_id, created_seq desc)`.
- MongoDB `migrations/mongo/0002-history.json`: collection `pf_history`, indexes `seq` and `formId, seq`, as for answers.
- The two stores add `history: 'pf_history'` to their collection map. The memory store needs nothing. IndexedDB gets a new object store in a database version bump (`onupgradeneeded` adds `pf_history`, existing stores stay).
- The expected step of the server becomes 2. A database on step 1 is refused at start, as in Part 1 (D-10). A form made with Part 1 opens with an empty history. Its first write keeps the stored state as an entry first (`recordHistory` option `before`), so the write can be undone.
- The shared contract suite (`packages/core/src/testing/contract.ts`) runs its checks for `history` too (T-HIS-010).

## 7. The form page (D-28)

`packages/web/src/formpage/` holds `FormPage.tsx`, the fields (moved from `fill/`), the answer store and the draft helpers that do not need a backend.

```ts
interface FormPageProps {
  form: Form;                               // JSON of a form or of a version's copy
  initialValues?: Answers;
  readOnly?: boolean;                       // nothing can be sent
  onSubmit?(answers: Answers): Promise<SubmitResult> | SubmitResult;
  onValuesChange?(values: Answers): void;   // for the draft kept by Fill
}
```

It builds the answer schema itself with `jsonSchemaFor(form)` from core when it is not given one, shows sections, conditions and mistakes, and calls `onSubmit` with the checked answers. It does not send, store a draft, or know about a version number. `Fill.tsx` wraps it: backend calls, answer id, draft in local storage, closed and full messages. The preview, the history view and the import preview pass `readOnly`.

The boundary test (T-PRV-003) reads every file under `formpage/` and fails on an import path that reaches `backend`, `editor`, `screens` or `hooks`, or a package other than `react`, `react-dom` and `@portable-forms/core`.

## 8. Limits and closing (D-32)

One core function decides whether an answer may be stored:

```ts
answerGate(form, { status, closesAt, maxAnswers }, { now, storedCount }): { open: true } | { open: false; code: 'E_FORM_CLOSED' | 'E_LIMIT'; reason: 'closed' | 'date' | 'limit' }
```

Order inside the answer route of Part 1 (SPEC): existence, a stored answer with the same id and content (returned as it is), then state: status `closed`, then the closing date (E_FORM_CLOSED), then not published, then the count against `maxAnswers` (E_LIMIT), then rules. The count reads answers of the form in pages of 1000 and stops at `maxAnswers`, so it reads at most 10 pages. After `store.create` the route counts again. When the count is above `maxAnswers` (two answers for the last place) the route deletes its own answer and answers E_LIMIT, the same way it already handles a form deleted in between. The device backend calls the same function and the same two-step check.

`GET /api/public/forms/{id}` returns `status` (`published` or `closed`), and for a closed form `closedReason` (`closed`, `date` or `limit`), and `closesAt` while the form is open. It never returns the number of answers. The fill page says "This form closed on 3 March 2028." or "This form has all the answers it takes."

## 8b. Add question list and limits per question (D-37 to D-41)

Add-on of Part 2. It refers to `SPEC.md` and does not repeat it.

### The table of inputs carries the picture and the help line (D-39)

`KINDS` in `packages/web/src/editor/kinds.ts` becomes `{ type, name, help, Icon }[]`. `Icon` is a small React component that draws inline SVG with `currentColor`, `aria-hidden` and no external file. The Add question list maps over `KINDS`. A test (T-ADD-002) takes every `InputType` that core lists and fails when a row, an icon or a help line is missing. Names: "Short text", "Message box", "Email", "Single choice", "Multiple choice" (D-40).

### Limit fields (D-37)

| Field | Types | Rule |
|---|---|---|
| `minLength` | shortText, longText | Whole number from 1 to the cap of the type, not above `maxLength` |
| `maxLength` | shortText, longText | Whole number from 1 to the cap of the type (500, 5000). Absent means the cap. |
| `minChoices`, `maxChoices` | checkboxes | As in F-TYP-03 |

`limits.ts` in `core/src/format/` gets `TEXT_CAPS = { shortText: 500, longText: 5000 }` and `textLimitProblem(type, min, max): string | undefined`, which returns a sentence (the same sentences serve the editor, `validateForm` and import). `validateForm` refuses the fields on any other type, and a value that fails the rule, with E_VALIDATION and the path. Both fields are optional, so a form of format 2 made before the add-on is valid and there is no format step.

### One count (D-38)

`core/src/inputs/length.ts` exports `codePoints(text): number` (`[...text].length` style, without building the array for long text: a loop over `codePointAt`) and `lengthProblem(text, { min, max }): { kind: 'over' | 'under'; by: number } | undefined`. The answer checker of short text and message box uses it after trimming. The JSON Schema of the answers keeps `minLength` and `maxLength`. Because JSON Schema counts code units, the text handlers do not pass these two words to the schema validator when the limits differ from the cap, they check by `lengthProblem` in `isShape`/`validate` instead, and keep the schema for the cap alone (`maxLength` of the cap is safe because code points never exceed code units). The fill page calls the same `lengthProblem` for the counter and the mistake, so the browser and the server cannot differ (T-LIM-004).

Sentences come from one function of core, `lengthMessage(problem)`: "Your answer is 2 characters too long", "Your answer is 1 character too long", "Your answer is 3 characters too short", "Your answer is 1 character too short". The hint before typing comes from `lengthHint({ min, max }, cap)`: "At most 100 characters", "At least 3 characters", "Between 3 and 100 characters". A handler that has no `maxLength` says the cap ("At most 500 characters") only in the editor, not on the fill page, unless the designer set it.

### Fill page

The text field component shows the hint under the label (linked by `aria-describedby`), the counter "12 of 100 characters" that updates at once (Part 3 changed this; in Part 2 it waited 800 ms) and a second element with the same sentence in a polite live region that updates after 800 ms without typing, and the mistake as now. It sets no `maxLength` attribute on the input, so paste is never cut. Only the changed field redraws (NF-PERF-01): the counter is local state of the field.

### The Limits section

`packages/web/src/editor/Limits.tsx` is a closed section (button with `aria-expanded`) that holds the fields of the type. Multiple choice reuses `ChoiceLimits.tsx`. Every change goes through `setQuestionLimits` in `core/src/editor/commands.ts` (the command that already holds the choice rule), which returns the sentence of `textLimitProblem` or `choiceLimitProblem` as E_VALIDATION and changes nothing. The editor shows the sentence beside the field and keeps the typed number in the field until corrected.

### Type change (D-41)

`typeChange.ts` gets one more `Loss` kind, `{ kind: 'textRange'; min?: number; max?: number }`, for limits dropped because the new type cannot hold them. Going from message box to short text: `maxLength` or `minLength` above 500 is a loss and is removed; values up to 500 stay. Going from short text to message box: values stay. Going to single choice: `minChoices` and `maxChoices` are the existing `choiceLimits` loss. The confirmed change returns the form without those fields, and the editor's Undo restores the whole earlier form, so the limits return with the type (T-LIM-006).

### History and file

`diffForms` already names `limits` for choices. It now also names `minLength` and `maxLength`. `describeChanges` adds the phrase `Limits of "Name" changed` for one question and `Limits of N questions changed` for more, after the count of changed questions. `importExport.ts` keeps the fields of the question in export and import (`pick` list) and import validates them with `validateForm` (T-LIM-007).

### Openapi and server

`openapi.yaml` gets `minLength` and `maxLength` on `Question`. The server needs no route change: the form save, publish and import paths call `validateForm`, and the answer route calls the answer checker.

## 9. Import, export, CSV, QR

### Export and import (D-29)

```ts
exportForm(form): string                            // stable JSON text, 2 spaces, newline at the end
parseImport(text, { ids, maxBytes? }): { ok: true; form: Form } | { ok: false; problems: { path: string; reason: string }[] }
```

- `exportForm` writes keys in a fixed order: `formatVersion`, `title`, `description`, `closesAt`, `maxAnswers`, `root`, `items` (root first, then the order of reading, each item's keys in a fixed order). It omits `id`, `revision`, `status`, `publishedVersion`, `frozenNames`, `createdAt`, `updatedAt`.
- `parseImport` does, in this order: size (`maxBytes`, default 262144, measured in bytes of the text); `JSON.parse` in a try (the reason is the fixed sentence "The file is not valid JSON.", the parser's own message is never shown); the scan for the keys `__proto__` anywhere (path and reason "This name is not allowed."); `migrateForm` (a format above 2 gives the reason "This file was made by a newer version of Portable Forms."); add a new `id`, `status: 'draft'`, `revision: 1`; the checks of `checkForm` (same limits and rules as a save, so the same sentences as in the editor). Every problem becomes `{ path, reason }`. A reason is a fixed sentence and never holds text from the file.
- The import preview is the form page with `readOnly`. Nothing is stored until the designer accepts. Accepting calls the normal create with `kind: 'import'`.
- The seeded generator `randomForm(seed)` (a 32-bit PRNG, about 30 lines, in `core/src/testing/`) makes valid forms with sections, all five inputs, options, conditions that point to earlier questions, limits and a closing date. `randomAnswers(form, seed)` fills every shown question. T-IMP-005 runs 200 seeds: export, import, equal form, and the answers pass `validateAnswer` of both forms. No new package (D-29).

### CSV (D-30)

`answersToCsv(entries): string` in core, where an entry is `{ answer, form }` (the answer and the form copy of its version), newest first as given. Steps: columns as in F-CSV-01 R3, cell text from `answerLabels`, guard, RFC 4180 quoting, CRLF, a BOM (`\uFEFF`) at the start so that a spreadsheet reads UTF-8. The web app pages through `GET /api/forms/{id}/answers` (and the device backend's equivalent) and then builds the file in the browser with a `Blob` and an anchor with `download`. No new endpoint.

The guard is applied before quoting, to every cell that starts with one of `= + - @ \t \r`. A cell that already starts with a single quote gets a second one only when it started with a trigger character. T-CSV tests cover each trigger, a quote inside a field, a line break, an empty answer and a version with other columns.

### QR (D-27)

`uqr` (MIT) returns the matrix of dark and light modules for a text. `QrCode.tsx` in web draws one `<svg viewBox>` with one `<path>` made from the matrix, a quiet zone of 4 modules, `role="img"` and a `<title>`. No `innerHTML`, no inline style. A test decodes nothing (no decoder package): it checks that the matrix is generated from the exact link, that the size grows with the link, and that the component has no attribute the CSP would refuse. The decode check is a manual one in the runbook (not run here, listed in PROGRESS.md).

## 10. Focus and inert (D-31)

On a phone (up to 719 px) the open question covers the list. The editor sets the `inert` attribute on the wrapper of the list, the toolbar and the Delete form button while a question is open (React 19 supports `inert` as a boolean prop). On wide screens both panes stay reachable. Focus returns to the opened row on Back. The same wrapper is used while pick-up mode or a dialog covers other controls. A jsdom test checks the attribute from the same width rule the CSS uses. The e2e test tabs around in the phone projects and asserts that focus never lands on an element behind the question.

## 11. Screens and routes

| Screen | Hash route | Note |
|---|---|---|
| Forms list | `#/` | New buttons: Copy (per row), Open file |
| Editor | `#/forms/<id>` | New: sections, Move, Change type, Preview, Save as file, History, QR code, closing date and limit |
| History | `#/forms/<id>/history` | List, open an entry (`#/forms/<id>/history/<entryId>`), compare, restore |
| Responses | `#/forms/<id>/answers` | New: Export CSV |
| Import preview | `#/import` | Holds the parsed form in memory only |

## 12. Tests

### Functional (F-ID to tests)

| T-ID | F-IDs | Layer | What it shows |
|---|---|---|---|
| T-SCT-001 | F-SEC-01 | core | Add a section at a place, title optional, limits of 50 sections and of 100 questions across sections |
| T-SCT-002 | F-SEC-01 | core | A section inside a section is refused, and reading order expands sections |
| T-SCT-003 | F-SEC-02 | core | Rename, delete without questions keeps order in the root, delete with questions |
| T-SCT-004 | F-SEC-03, F-SEC-04 | web | Open and close does not change the form. The fill page hides the title of a section with no shown question |
| T-SCT-005 | F-SEC-03, F-SEC-04 | e2e | Make a section, fill it, close and open it, rename it, see its title on the fill page |
| T-SCT-006 | F-SEC-02 | e2e | Delete a section with and without its questions |
| T-CPY-001 | F-CPY-01 | core, api | A copy has a new id, revision 1, no frozen names, no published version, no limit, and the title of the old one with a prefix |
| T-CPY-002 | F-CPY-01 | e2e | Copy from the list opens an editor with the same questions |
| T-MOV-001 | F-MOV-01 | core | Move changes only two lists, refuses a place inside itself, a section only goes to the root |
| T-MOV-002 | F-MOV-02 | core | `possiblePlaces` equals the set that `moveItem` accepts, for generated forms |
| T-MOV-003 | F-MOV-03 | web | Pick up lights the places, Enter places, Escape cancels, focus stays on the row |
| T-MOV-004 | F-MOV-04 | web | Drag and drop uses the same command, the list does not shrink while dragging (Move without dragging still shrinks it), a drop elsewhere changes nothing. A finger pulling the handle lifts the row at once, and holding still for 250 ms does too. The handle is 44 px wide and high and its row refuses text selection |
| T-MOV-005 | F-MOV-05 | core, web | Up and down cross a section border |
| T-MOV-006 | F-MOV-01, F-CND-05 | core | A move that puts a question before its condition's question is allowed and reported |
| T-MOV-007 | F-MOV-03 | e2e | Pick up and place with the keyboard: arrow keys, Enter, Escape, focus, one Undo |
| T-MOV-008 | F-MOV-04 | e2e | Drag with the mouse to the last place, then Undo |
| T-MOV-009 | F-MOV-04 | e2e | A drop outside the lit places and Escape during a drag change nothing |
| T-MOV-010 | F-MOV-05 | e2e | Down leaves a section and Up comes back |
| T-MOV-012 | F-MOV-04 R8 | e2e (Chromium only) | With a finger, the headings, rows, sections and buttons stay at the same place on the screen when a question is held, dragged and dropped, also in a published form scrolled to its end |
| T-MOV-011 | F-MOV-04 | e2e (Chromium only) | Real touch events: the touch is refused, a pull starts the drag at once, a label follows, the page scrolls at the edge, the last place is marked, the drop lands there. Not covered: a finger drag in WebKit, because Playwright cannot send a moving touch in WebKit |
| T-TYP-001 | F-TYP-01 | core | Every row of the table works. A pair outside it is refused |
| T-TYP-002 | F-TYP-02 | core | Losses are returned, an unconfirmed change is refused, a confirmed one drops the limits |
| T-TYP-003 | F-TYP-03 | core | Limits on choices: rules, schema `minItems` and `maxItems`, lowering when an option goes |
| T-TYP-004 | F-TYP-01 | core | The table names only existing types and no row has equal ends |
| T-TYP-005 | F-TYP-02 | e2e | The dialog says what is lost, Cancel changes nothing, the change keeps the question |
| T-TYP-006 | F-TYP-03 | e2e | Limits on choices set in the editor and held on the fill page |
| T-ADD-001 | F-ADD-01 | web | The Add question list has one row for each input, with picture, name and help line, 44 px or more, and adds the question |
| T-ADD-002 | F-ADD-02 | web | Every `InputType` of core has a name, an icon and a help line in `KINDS` |
| T-ADD-003 | F-ADD-01 | e2e | The list passes axe and works with the keyboard in both modes |
| T-LIM-001 | F-LIM-01, F-LIM-04 | core | The text limit rules: caps 500 and 5000, min not above max, refused on other types |
| T-LIM-002 | F-LIM-02, F-LIM-03 | core | Counting by code points (an emoji is one), the sentences "Your answer is 2 characters too long", "Your answer is 3 characters too short", the fewest counts only when answered |
| T-LIM-003 | F-LIM-02 | web | The fill page says the limit before typing, counts, never cuts pasted text, shows the mistake |
| T-LIM-004 | F-LIM-03 | core, api | Browser and server checks give the same result for the same text, and a Part 1 form opens as before |
| T-LIM-005 | F-LIM-01, F-LIM-04 | web | The Limits section is closed at first, shows the cap, refuses unmeetable limits with a sentence and saves nothing |
| T-LIM-006 | F-TYP-04 | core, web | A limit the new type lacks is dropped after the notice, Undo restores it, a limit valid for both stays |
| T-LIM-007 | F-LIM-05 | core | History words for a changed limit, export and import keep the limits and refuse unmeetable ones |
| T-LIM-008 | F-LIM-01, F-LIM-02 | e2e | Set limits in the editor, publish, see the hint and the counter on the fill page, send too long and see the mistake |
| T-HIS-001 | F-HIS-01 | core | `describeChanges` words for each kind of change |
| T-HIS-002 | F-HIS-02 | core | Coalescing at 9 minutes 59 seconds, new entry at 10 minutes, publish closes an entry |
| T-HIS-003 | F-HIS-03 | core | Retention keeps every publish entry and 50 others |
| T-HIS-004 | F-HIS-01, F-HIS-04 | api | Save, publish and create write entries. A form of Part 1 has an empty list. Paging |
| T-HIS-005 | F-HIS-05, F-HIS-06 | core, web | `diffForms` added, removed, changed, moved. The view is read only |
| T-HIS-006 | F-HIS-03 | api | Deleting a form deletes its history |
| T-HIS-007 | F-HIS-01 | web | The device backend records the same entries as the server for the same steps |
| T-HIS-008 | F-HIS-04 | e2e | Make changes, open History, see the words |
| T-HIS-009 | F-HIS-01 R5 | api | A failing history write does not fail the save |
| T-HIS-010 | NF-DATA-02 | contract | The store contract suite for `history` on memory, IndexedDB, PostgreSQL, MongoDB |
| T-RST-001 | F-RST-01 | core, api | Restore makes the snapshot the draft, adds an entry, keeps older entries, versions and answers |
| T-RST-002 | F-RST-02 | core | A restored question gets its frozen name and option values, and a free name when the snapshot's name is frozen for another |
| T-RST-003 | F-RST-01 R4 | api | A stale revision is E_CONFLICT |
| T-RST-004 | F-RST-01 | e2e | Restore from the history screen after a confirmation |
| T-PRV-001 | F-PRV-01 | web | The form page shows sections, conditions, mistakes and limits from JSON alone |
| T-PRV-002 | F-PRV-02 | web | The preview follows edits and cannot send |
| T-PRV-003 | F-PRV-03 | web | The import boundary test for `formpage/` |
| T-IMP-001 | F-IMP-01 | core | Export is stable, omits the server fields, file name from the title |
| T-IMP-002 | F-IMP-02 | core | Problems as place and reason, limits, size, not JSON, not an object |
| T-IMP-003 | F-IMP-03 | core | Format 0 and 1 are converted, a newer format is E_FORMAT_TOO_NEW |
| T-IMP-004 | F-IMP-04 | core, web | `__proto__` is refused, markup in a label shows as text |
| T-IMP-005 | F-IMP-04 | core | 200 seeded forms: export, import, equal, and the generated answers pass |
| T-IMP-006 | F-IMP-02 | e2e | Open a file, see the preview, accept, edit |
| T-IMP-007 | F-IMP-02 | e2e | A wrong file is refused with place and reason and nothing is stored |
| T-IMP-008 | F-IMP-04 | e2e | Markup in a file shows as text |
| T-CSV-001 | F-CSV-01 | core | Columns, order, newest first, header only when empty |
| T-CSV-002 | F-CSV-01 | core | RFC 4180 quoting of comma, quote and line breaks |
| T-CSV-003 | F-CSV-01 R6 | core | Each trigger character gets a quote in front |
| T-CSV-004 | F-CSV-01 | core | Several versions with different columns |
| T-CSV-005 | F-TYP-02 R4 | core | A data name that changed from text to list across versions is shown right |
| T-CSV-006 | F-CSV-01 | e2e | The download has the expected first lines |
| T-QRC-001 | F-QRC-01 | web | The matrix comes from the link, the SVG has a title and no forbidden attribute |
| T-QRC-002 | F-QRC-01 | e2e | A published form shows a code with a text alternative |
| T-CLS-001 | F-CLS-01 | core, api | A closing date in the past refuses with E_FORM_CLOSED, the replay still passes |
| T-CLS-002 | F-CLS-02 | core, api | The limit refuses with E_LIMIT, a deleted response frees a place. The editor words it as response limit |
| T-CLS-003 | F-CLS-02 R3 | api | Two answers for the last place: one stays, one is E_LIMIT |
| T-CLS-004 | F-CLS-03 | web | The fill page says closed by date and full, never shows the count |
| T-CLS-005 | F-CLS-01, F-CLS-02 | e2e | A form with a limit of 1 takes one answer and then says it is full |
| T-CLS-006 | F-CLS-01 R5 | core | Closing date and limit validation |
| T-FOC-001 | F-A11Y-01 | web | The list, toolbar and Delete form are inert while a question covers them on a phone |
| T-FOC-002 | F-A11Y-01 | e2e | Tab loop in chromium-phone and webkit-phone never reaches a control behind the question |
| T-FOC-003 | F-A11Y-01 | e2e | Every control the Tab key reaches shows a focus ring of at least 2 px |
| T-LAY-003 | F-LAY-01 | e2e | At 720 px the list and the question are side by side, nothing scrolls sideways, buttons are 44 px |
| T-LAY-004 | F-LAY-01 | e2e | At 719 px the question covers the screen |
| T-FMT-001 | NF-SEC-10 | core | `__proto__` and ids with a leading double underscore are refused, frozen names survive publish |
| T-FMT-002 | F-SEC-01 | core | Migration 1 to 2 only changes the number. A stored version of format 1 is read |

### Technical

| T-ID | What | Layer |
|---|---|---|
| T-TEC-10 | Restart keeps history: stop and start the server on PostgreSQL, the entries are still there | e2e (CI with PostgreSQL) |
| T-TEC-11 | A database on step 1 is refused at start, on step 2 is accepted | server test, db-tests |
| T-TEC-12 | Upgrade: a form and answers made at step 1 and format 1 open after migration 0002, with an empty history | db-tests |
| T-TEC-13 | Sizes: a 256 KiB file, 257 KiB is refused before parsing, 100 questions and 50 sections pass, 101 and 51 are refused | core |
| T-TEC-14 | Volume: 10,000 answers give a CSV in under 2 seconds, 1,000 history saves keep 50 other entries | core |
| T-TEC-15 | Restore after a publish: versions and answers are unchanged (byte for byte) | api |
| T-TEC-16 | A foreign Host or Origin is refused on the three history routes | server |
| T-TEC-17 | The device version loads under the CSP with the QR code and the download, no `securitypolicyviolation` | e2e |
| T-A11Y-002 | axe on the history list, an entry, compare, import preview, sections, pick-up mode, type change dialog and the closing date form, at phone and desktop size in both engines | e2e |
| T-PERF-002 | `recordHistory` on 100 questions under 50 ms, counted redraws on a form with sections stay at one field per key press | core, web |

Each F-ID appears in at least one row of the first table. The scenarios are in `features/sections.feature`, `move.feature`, `types.feature`, `history.feature`, `import-export.feature` and `limits.feature`.

## 13. Risks and what is not done

- The history write can fail after the form write (F-HIS-01 R5). One change can then be missing from the list. The next save records the full state, because each snapshot is a whole form.
- `uqr` is at version 0.1.x. If it does not fit (size, a bug, an abandoned package), the fallback is an own encoder of about 300 lines, and D-27 is replaced.
- Drag and drop on a touch device depends on pointer events in WebKit. The pick-up flow and the buttons are the way that always works (SPEC: everything works without dragging).
- The decode check of the QR code is manual (runbook, not run here).
