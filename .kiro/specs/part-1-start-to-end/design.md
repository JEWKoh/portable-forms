# Part 1: Start to end, design

Refers to `SPEC.md` (error codes, order of checks), `DECISIONS.md` (D-nn) and `openapi.yaml` (contract). Requirements: `requirements.md`.

## 1. Modules and boundaries

| Module | Path | Owns | Never does |
|---|---|---|---|
| core | `packages/core` | Format, conversion, input handlers, conditions, schema generation, answer checking, store contract types, memory store, form editing commands with undo | Use a Node or browser API, or do input and output |
| server | `packages/server` | HTTP API, Host and Origin check, limits, serving built files from memory, PostgreSQL and MongoDB stores, migrate command | Decide a form rule (it calls core) |
| web | `packages/web` | Screens, autosave, local answer drafts, IndexedDB store, two modes (`server` and `device`) chosen at build | Decide a form rule (it calls core) |
| e2e | `e2e` | Playwright journeys and technical checks | Import code from other modules except types |

Dependencies point one way: web and server use core. Core uses only `@cfworker/json-schema`.

## 2. Data

Form document (`pf_forms`, see `openapi.yaml` schema `Form`): `formatVersion` (now 1), `id`, `revision`, `title`, `description`, `status`, `publishedVersion`, `root` (id of the top container), `frozenNames` (owned by the store, see D-21), `items` (map by id: questions and containers).

- A question: `id`, `kind: question`, `type`, `label`, `help`, `required`, `dataName`, `options` (each with a fixed id, a label and a value made from the label), `condition` (`questionId`, `op`, `values`).
- A container: `id`, `kind: container`, `children` (ordered ids). Part 1 has one container, the root.
- "Earlier" means earlier in the order of the root container. A move changes only the list of ids.
- Conditions keep option ids, so a label can change without breaking a condition. Answers hold option values (made from the label, frozen at publish, D-21), so they stay readable outside the program.
- `frozenNames`: `{ [questionId]: { dataName, options?: { [optionId]: value } } }`, written by publishing and never inside a version's copy of the form.

Version document (`pf_versions`): `formId`, `version`, `publishedAt`, a copy of the form, and the generated `answerSchema`. Answer document (`pf_answers`): `id`, `formId`, `version`, `submittedAt`, `values` keyed by data name.

Store record: `{ id, formId?, revision, doc, createdAt }`. PostgreSQL: one table per collection with `id text collate "C" primary key`, `form_id text collate "C"`, `revision integer`, `created_seq bigint`, `doc jsonb`. MongoDB: the same fields, `_id` as the id. The list cursor is `(created_seq, id)`, newest first, so it is stable. A step table `pf_steps` holds the number of the last step.

Recovery on restart: nothing is held in memory except rate counters and the built files.

## 3. Endpoints

All paths are in `openapi.yaml`. Callers: the web app (designer) and the fill page (respondent). There are no roles because there is no login (D-14).

| Method | Path | Caller | Request | Response | Errors | F-IDs |
|---|---|---|---|---|---|---|
| GET | /api/health | any | none | status, step | E_HOST_FORBIDDEN | F-STO-05 |
| GET | /api/forms | designer | cursor, limit | page of FormSummary | E_BAD_REQUEST | F-FRM-01 |
| POST | /api/forms | designer | Form | 201 or 200 Form | E_VALIDATION, E_CONFLICT | F-FRM-02, F-QST-07 |
| GET | /api/forms/{id} | designer | none | Form, ETag | E_NOT_FOUND, E_FORMAT_TOO_NEW | F-FRM-03, F-STO-04 |
| PUT | /api/forms/{id} | designer | Form, If-Match | Form | E_VALIDATION, E_CONFLICT, E_PRECONDITION_REQUIRED, E_LIMIT, E_FORMAT_TOO_NEW | F-FRM-03, F-QST-07, F-STO-04 |
| DELETE | /api/forms/{id} | designer | none | 204 | E_NOT_FOUND | F-FRM-06 |
| POST | /api/forms/{id}/publish | designer | If-Match | Form | E_VALIDATION, E_CONFLICT | F-FRM-04, F-CND-06 |
| POST | /api/forms/{id}/close | designer | If-Match | Form | E_FORM_NOT_PUBLISHED, E_CONFLICT | F-FRM-05 |
| GET | /api/forms/{id}/versions | designer | cursor | page of Version | E_NOT_FOUND | F-FRM-04 |
| GET | /api/forms/{id}/versions/{n} | designer | none | Version | E_NOT_FOUND | F-FRM-04 |
| GET | /api/forms/{id}/answers | designer | cursor, limit | page of Answer with labels | E_NOT_FOUND | F-ANS-01 |
| DELETE | /api/forms/{id}/answers/{aid} | designer | none | 204 | E_NOT_FOUND | F-ANS-02 |
| GET | /api/public/forms/{id} | respondent | none | PublicForm | E_NOT_FOUND, E_FORM_NOT_PUBLISHED | F-FIL-01, F-FIL-05 |
| POST | /api/public/forms/{id}/answers | respondent | AnswerInput | 201 or 200 Answer | E_VALIDATION, E_HIDDEN_ANSWER, E_CONFLICT, E_FORM_CLOSED, E_FORM_NOT_PUBLISHED, E_NOT_FOUND, E_RATE_LIMITED | F-FIL-01, F-FIL-04, F-FIL-05, F-FIL-06, F-CND-03 |

Every path can also return E_HOST_FORBIDDEN, E_BODY_TOO_LARGE, E_UNSUPPORTED_MEDIA, E_BAD_REQUEST and E_INTERNAL (NF-SEC-01, 03, 04, 05). The server also serves the built web files at `/` from memory.

Publish and close happen in the server (and in the device store) through one core function, so both modes give the same result. Deleting a form deletes its versions and answers in the order answers, versions, form.

Settings (environment): `PF_DATABASE` (`postgres` or `mongo`), `PF_POSTGRES_URL`, `PF_MONGO_URL`, `PF_PORT` (default 3000), `PF_HOST` (default 127.0.0.1), `PF_ALLOW_NETWORK`. No default holds a secret.

## 4. Trust boundaries

| Boundary | Checked on receipt | Checked on the reply of the next part |
|---|---|---|
| Browser to server | Host, Origin, size, content type, rate, JSON shape and characters, then core rules | The web app treats a problem body as data and shows only a sentence |
| Server to store | Only values that passed the core. Ids are strings matching the id pattern | The store returns documents. The server converts them with the format steps and refuses a newer format |
| Browser to IndexedDB | The same core rules before writing | Format steps on read |

## 5. Requirement table

| F-ID | Requirement | Scenario file | Part |
|---|---|---|---|
| F-FRM-01 | List of forms | features/forms.feature | 1 |
| F-FRM-02 | Create a form | features/forms.feature | 1 |
| F-FRM-03 | Edit a form | features/forms.feature | 1 |
| F-FRM-04 | Publish a form | features/forms.feature | 1 |
| F-FRM-05 | Close a form | features/forms.feature | 1 |
| F-FRM-06 | Delete a form | features/forms.feature | 1 |
| F-QST-01 | Add a question | features/questions.feature | 1 |
| F-QST-02 | Edit a question | features/questions.feature | 1 |
| F-QST-03 | Copy a question | features/questions.feature | 1 |
| F-QST-04 | Delete a question | features/questions.feature | 1 |
| F-QST-05 | Order questions | features/questions.feature | 1 |
| F-QST-06 | Undo | features/questions.feature | 1 |
| F-QST-07 | At most 100 questions | features/questions.feature | 1 |
| F-QST-08 | Saves by itself | features/questions.feature | 1 |
| F-LAY-01 | Phone and wide layout | features/questions.feature | 1 |
| F-CND-01 | Show a question by condition | features/conditions.feature | 1 |
| F-CND-02 | Chains | features/conditions.feature | 1 |
| F-CND-03 | Hidden means not required, sent or stored | features/conditions.feature | 1 |
| F-CND-04 | Typed values come back | features/conditions.feature | 1 |
| F-CND-05 | Editor cues | features/conditions.feature | 1 |
| F-CND-06 | Moving or deleting an earlier question | features/conditions.feature | 1 |
| F-CND-07 | One schema, one rule set | features/conditions.feature | 1 |
| F-FIL-01 | Fill page | features/fill.feature | 1 |
| F-FIL-02 | All mistakes at once | features/fill.feature | 1 |
| F-FIL-03 | Nothing typed is lost | features/fill.feature | 1 |
| F-FIL-04 | Sending twice stores one | features/fill.feature | 1 |
| F-FIL-05 | Not published and closed | features/fill.feature | 1 |
| F-FIL-06 | Versions | features/fill.feature | 1 |
| F-FIL-07 | Options in columns | features/fill.feature | 1 |
| F-ANS-01 | List responses | features/answers.feature | 1 |
| F-ANS-02 | Delete a response | features/answers.feature | 1 |
| F-STO-01 | Server mode | features/storage-modes.feature | 1 |
| F-STO-02 | Device mode | features/storage-modes.feature | 1 |
| F-STO-03 | One contract for every store | features/storage-modes.feature | 1 |
| F-STO-04 | Format version | features/storage-modes.feature | 1 |
| F-STO-05 | Database steps | features/storage-modes.feature | 1 |
| F-STO-06 | GitHub Pages | features/storage-modes.feature | 1 |

## 6. Test plan

Files that hold tests carry the T-ID in the test name, for example `it("T-FRM-002: ...")`. Every T-ID covers exactly one F-ID or NF-ID. Levels: unit, API (server through HTTP with the memory store), contract (shared store suite), component (web, jsdom), e2e (Playwright). PostgreSQL and MongoDB contract tests run in CI only.

### Functional tests

| T-ID | F-ID | Level | Given | When | Then |
|---|---|---|---|---|---|
| T-FRM-001 | F-FRM-01 | API | 3 forms | list | newest first with answer counts, a cursor when over the limit |
| T-FRM-002 | F-FRM-02 | API | no form | create with id A | 201, revision 1, draft, no questions |
| T-FRM-003 | F-FRM-02 | API | form A exists | same create again, then with other content | 200 with one form, then E_CONFLICT |
| T-FRM-004 | F-FRM-03 | API | form at revision 1 | replace with If-Match "1" | revision 2 |
| T-FRM-005 | F-FRM-03 | API | form at revision 2 | replace with If-Match "1", and with none | E_CONFLICT, E_PRECONDITION_REQUIRED, stored form unchanged |
| T-FRM-006 | F-FRM-04 | API | valid draft | publish twice with a change between | versions 1 and 2, version 1 unchanged |
| T-FRM-007 | F-FRM-04 | API | draft with a broken condition | publish | E_VALIDATION listing the question |
| T-FRM-013 | F-FRM-04 | unit | a question with no text, at place 2 | publish | E_VALIDATION "Question 2 has no text yet.", nothing is published, no `untitled_question` is frozen |
| T-FRM-008 | F-FRM-05 | API | published, and draft | close each | closed, E_FORM_NOT_PUBLISHED |
| T-FRM-009 | F-FRM-06 | API | form with versions and answers | delete | all gone, a delete repeated after a stop halfway removes the rest, a delete with nothing left E_NOT_FOUND |
| T-FRM-010 | F-FRM-04 | unit | question published once | label changes, publish again | data name is the same |
| T-QST-001 | F-QST-01 | unit | empty form | add each of the five types | each added with a data name, and a sixth type is refused |
| T-QST-002 | F-QST-02 | unit | a question | change label, help, required, options | stored, ids of options stay |
| T-QST-003 | F-QST-02 | unit | two questions with the same label | add both | data names differ by a number |
| T-QST-010 | F-QST-02 | unit | a form published once, a question added after | rename it, publish, rename again | the name follows the label until that publish, then stays |
| T-QST-011 | F-QST-02 | unit | a published question "Mail", then deleted | add a question "Mail" | its data name is `mail_2` |
| T-QST-012 | F-QST-02 | unit | options "18 or over", "Under 18" and a clash | derive values, publish, edit labels, delete and add | digit start allowed, unique, frozen, never reused |
| T-FRM-014 | F-FRM-04 | unit, API | a choice with no option, one option with a text, or an option without a text | publish | E_VALIDATION "Question 1 needs at least 2 options." or "Question 1 has an option without a text.", nothing is published, the same on the server and the device |
| T-INP-010 | F-FIL-02 | unit | addresses such as `a..b@x.com`, `.a@x.com`, `a@x`, `a@x.c`, `a@-x.com` and valid ones such as `o'neil@x.org` | check | the wrong ones are refused, the valid ones pass, a long wrong address is refused at once |
| T-QST-013 | F-QST-02, F-FRM-04 | e2e | a new question and a new choice question | look at the fields, type, clear, press Publish | empty fields with the placeholders "Untitled question" and "Option 1", clearing brings the placeholder back, Publish names "Question 2 has no text yet.", shows "Please fill in this field" under each empty field (question text, options), focuses the first, and the messages go when the fields are filled, the button "Responses" shows only after publishing |
| T-QST-004 | F-QST-03 | unit | a question with options | copy | new ids, copy right after, no link from others |
| T-QST-005 | F-QST-04 | unit | a question in a chain | delete | removed from children, dependants flagged |
| T-QST-006 | F-QST-05 | unit | three questions | move one down, and the last one down | one id moved, second is refused |
| T-QST-007 | F-QST-06 | unit | three changes | undo twice, redo once | states match, undo disabled at start |
| T-QST-008 | F-QST-07 | unit | 79, 80 and 100 questions | count shown, add | text from 80, add refused at 100 |
| T-QST-009 | F-QST-07 | API | 101 questions | create or replace | E_LIMIT |
| T-QST-010 | F-QST-08 | component | editor open | type, wait 800 ms | one save, state text goes unsaved, saving, saved |
| T-QST-011 | F-QST-08 | component | server fails once | change | "Not saved. Trying again.", then saved |
| T-QST-012 | F-QST-08 | component | server answers E_CONFLICT | change | saving stops, local copy kept, reload asked |
| T-LAY-001 | F-LAY-01 | e2e | phone size | tap a row | the question covers the screen, Back returns |
| T-LAY-002 | F-LAY-01 | e2e | desktop size | click a row | the question stands beside the list |
| T-LAY-005 | F-FIL-07 | e2e | "Male", "Female", "Unknown", and a set with one option of 39 letters | open the fill page at 320, 440 and 1280 px | the short options stand in 2, 3 and 3 columns, the set with the long option in 1, the page never wider than the screen, no axe violation |
| T-CND-001 | F-CND-01 | unit | choice, text questions | evaluate each of the three rules | shown and hidden as defined, text offers only "given" |
| T-CND-002 | F-CND-02 | unit | chain of three | change the first answer | second and third follow |
| T-CND-003 | F-CND-03 | unit | hidden required question | check the answer | no mistake, value not in the result |
| T-CND-004 | F-CND-03 | API | hidden question with a value | send | E_HIDDEN_ANSWER, nothing stored |
| T-CND-005 | F-CND-04 | component | typed value, then hidden, then shown | toggle the earlier answer | the text is back, and not sent while hidden |
| T-CND-006 | F-CND-05 | component | chain of three | open the editor | indents by level and the line words read as in UIUX.md |
| T-CND-007 | F-CND-06 | unit | question with dependants | delete or move it | allowed, dependants listed |
| T-CND-008 | F-CND-06 | e2e | broken condition | look at Publish, fix, look again | disabled with a problem list, then enabled |
| T-CND-011 | F-CND-01 | unit | "is none of" on radio and checkboxes | no answer, then an answer | hidden, then by the rule; the schema agrees |
| T-CND-009 | F-CND-07 | unit | a form with conditions | generate the schema and check answers | schema is draft 2020-12, valid and invalid answers are told apart |
| T-CND-010 | F-CND-07 | unit | an answer with an object for text | check | E_VALIDATION, no throw |
| T-FIL-001 | F-FIL-01 | e2e | published form | open the link, answer, send | thank-you text, one answer stored |
| T-FIL-002 | F-FIL-02 | e2e | three mistakes | press Send | all three show under their fields with a thin red edge and "Please fill in this field" for the empty one, no box lists them, a spoken count, the page scrolls to the first and focus is on it |
| T-FIL-003 | F-FIL-03 | e2e | half-filled page | reload | values are back |
| T-FIL-004 | F-FIL-03 | e2e | network cut while sending | send, restore, send | kept, one answer stored |
| T-FIL-005 | F-FIL-04 | API | stored answer | send the same id again, then with other values | 200 one answer, E_CONFLICT |
| T-FIL-006 | F-FIL-05 | API | draft form | fetch and answer | E_FORM_NOT_PUBLISHED |
| T-FIL-007 | F-FIL-05 | API | closed form | answer | E_FORM_CLOSED |
| T-FIL-008 | F-FIL-06 | API | version 2 published after version 1 was opened | send for version 1 | stored with version 1 |
| T-FIL-009 | F-FIL-07 | unit | the options "Male", "Female", "Unknown"; "Monday", "Friday evening"; two Chinese texts; one option of 39 letters | choose the column class | the narrowest of 8, 12, 18 and 30 letters that holds the longest option, wide signs count two, over 30 letters gives one column |
| T-ANS-001 | F-ANS-01 | API | answers to two versions | list | newest first, labels of each version |
| T-ANS-002 | F-ANS-01 | API | 30 answers | list with limit 10 | cursor pages cover all without repeats |
| T-ANS-003 | F-ANS-02 | API | two answers | delete one | only that one is gone |
| T-STO-001 | F-STO-01 | API | server with memory store | whole journey through HTTP | works, only three collections named |
| T-STO-002 | F-STO-02 | e2e | device build | create, publish, fill, read answers | same screens, with the line about where data stays |
| T-STO-003 | F-STO-03 | contract | each store | run the suite | all pass |
| T-STO-004 | F-STO-04 | unit | format 0 document | read | converted to 1 step by step |
| T-STO-005 | F-STO-04 | API | format 99 document | read and replace | E_FORMAT_TOO_NEW, stored unchanged |
| T-STO-006 | F-STO-05 | API | database on step 0 | start the server | refuses with a plain message |
| T-STO-007 | F-STO-05 | contract | empty database | run migrate twice | step reached, second run changes nothing |
| T-STO-008 | F-STO-06 | manual | merge to main | open the Pages address on an iPhone | the app opens. Result recorded in PROGRESS.md |
| T-STO-009 | F-STO-03 | contract | each store | form with nested `frozenNames`, create and replace | maps come back as stored |

### Technical tests

| T-ID | F-ID or NF-ID | Level | Case | Expected |
|---|---|---|---|---|
| T-SEC-001 | NF-SEC-01 | API | Host `evil.example` | E_HOST_FORBIDDEN |
| T-SEC-002 | NF-SEC-01 | API | Origin from another site on a write | E_HOST_FORBIDDEN |
| T-SEC-003 | NF-SEC-02 | API | any page and answer | CSP and the other headers present |
| T-SEC-004 | NF-SEC-03 | API | NUL in a label and in an answer | E_BAD_REQUEST, store not called |
| T-SEC-005 | NF-SEC-03 | API | an object, a number, an array of objects as an answer | E_VALIDATION, no 500 |
| T-SEC-006 | NF-SEC-04 | API | body of 300 KiB, and 61 answers in a minute | E_BODY_TOO_LARGE, E_RATE_LIMITED |
| T-SEC-007 | NF-SEC-05 | API | a store that throws, and a request with a known answer text | E_INTERNAL with no detail, the log does not hold the text |
| T-SEC-008 | NF-SEC-06 | unit | default settings, and the network setting | host 127.0.0.1, then a warning line |
| T-SEC-010 | NF-SEC-11 | e2e | text such as `<script>`, `<img onerror>`, `javascript:`, `'); DROP TABLE`, `{"$gt":""}` in a title, a question, a help text, options, a section title and an answer | type it in the editor, preview, save as file, publish, fill and send, then open the responses, the history, the list and the saved file | it shows as the same text on every screen, nothing runs, no element is made from it, and the stored answer is the same text, with the server and on a device |
| T-SEC-011 | NF-SEC-11 | API | an object, a list or a number in place of a text, keys such as `$where` and `__proto__`, and a text that looks like a command | send answers and ids | refused with a 4xx, nothing stored; the command text is stored letter by letter |
| T-A11Y-001 | NF-A11Y-01 | e2e | each screen, 2 browsers, 2 sizes | no axe violation, reachable by keyboard. The walk has 120 seconds |
| T-PERF-001 | NF-PERF-01 | component | 100 questions | a key press renders one field |
| T-DATA-001 | NF-DATA-01 | contract | ids `a`, `B`, `_`, `é`, `10`, `9` | same order in PostgreSQL, MongoDB and memory |
| T-API-001 | NF-API-01 | API | every endpoint, success and error | response matches `openapi.yaml` |
| T-SUP-001 | NF-SUP-01 | CI | clean checkout | `npm ci` and `npm audit --audit-level=high` pass, no version with a range |

### End-to-end tests without an earlier ID

These are Playwright tests in `e2e/tests`. They run in Chromium and WebKit, at phone size (390 by 844) and desktop size (1280 by 800). Server mode uses the built server with the memory store. Device mode uses `vite preview` of a device build. Every screen state in a test is also checked with axe (T-A11Y-001).

| T-ID | F-ID or journey | Mode | Given | When | Then |
|---|---|---|---|---|---|
| T-E2E-01 | F-FRM-02, F-QST-01, F-QST-02, F-FRM-04 (J-1 to J-4) | server | forms list | create with an empty title, then a title, add three questions, publish | the title error, the editor, three rows, the share link |
| T-E2E-02 | F-CND-01, F-CND-04 (J-3) | server | a choice question and a dependent text question | choose No, type, choose Yes, choose No | shown, hidden, shown with the typed text back |
| T-E2E-03 | F-ANS-02 (J-7) | server | two answers | delete one and confirm | one is left, Cancel keeps it |
| T-E2E-04 | F-FRM-05 (J-9) | server | published form | close it, open the link | "This form takes no more answers." |
| T-E2E-05 | F-FRM-06 (J-10) | server | form with an answer | delete from the editor and confirm | gone from the list, the link says it is not available |
| T-E2E-06 | F-QST-07 | server | 99 questions | add the 100th | add button off with the reason, count shown |
| T-E2E-07 | F-QST-06 | server | a question added | Undo, Redo | row gone, row back |
| T-E2E-08 | F-QST-08 | server | editor | type, cut the save request, restore it | Unsaved changes, Saving..., All changes saved, Not saved. Trying again., All changes saved |
| T-E2E-09 | F-ANS-01 (J-6) | server | no answer, then one | open Responses | "No responses yet.", then the response with question labels |

### Technical end-to-end tests

| T-ID | NF-ID | Case | Expected |
|---|---|---|---|
| T-TEC-01 | F-STO-01, NF-DATA-01 | Server on PostgreSQL, form stored, server stopped and started again | the form is still there. Runs in CI only |
| T-TEC-02 | F-STO-05 | Server started on an empty PostgreSQL database | it stops with a non-zero code and the message about the step, and never listens. Runs in CI only |
| T-TEC-03 | NF-SEC-01 | Request with Host `evil.example` to the running server | 403 E_HOST_FORBIDDEN |
| T-TEC-04 | NF-SEC-02 | Open the app and walk a journey | the CSP header is on the page and the browser reports no violation |
| T-TEC-05 | NF-A11Y-01 | Create a form, add a question and publish with the keyboard only | every step works without a pointer |
