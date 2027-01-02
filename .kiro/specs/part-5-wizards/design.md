# Part 5: Long forms and wizards, design

Refers to `SPEC.md`, `DECISIONS.md` (D-54, D-69 to D-71, D-76 to D-87) and `UIUX.md`. Requirements: `requirements.md`.

## 1. Files

| File | Purpose |
|---|---|
| `packages/core/src/format/types.ts` | `Container.level`, the item kind `info`, `Form.layout`, `Form.review`, `Form.closing`, `Question.halfStars` |
| `packages/core/src/format/migrate.ts` | Step 3 to 4: the number only (D-80). `FORMAT_VERSION` becomes 4 |
| `packages/core/src/format/validate.ts`, `limits.ts` | Which child fits in which parent (D-79), 20 Pages and 10 Stages, the import refuses what is over |
| `packages/core/src/editor/layout.ts` | Change the layout, split by Sections, back to one page (F-EDT-02, F-EDT-03) |
| `packages/core/src/editor/pages.ts` | Add, rename, copy, delete Pages and Stages. Move is the Part 2 command with the new table |
| `packages/core/src/conditions.ts` | Conditions for containers, only on earlier questions (F-CND-09) |
| `packages/core/src/answer.ts`, `answerGate.ts` | Half stars, hidden containers, the same response in every layout |
| `packages/core/src/infoText.ts` | The mark `{{id}}` in an information text, replaced by the answer as plain text (D-96) |
| `packages/core/src/editor/special.ts` | Add, edit and delete an information text, make a declaration Page (D-98). The closing text and the review switch are `editForm` fields |
| `packages/core/src/wizard.ts` | Pure steps: the visible Pages, the Page to check answers as the last step, "Step 2 of 4", the next and the previous Page, the check of one Page |
| `packages/web/src/formpage/` | The Wizard steps (`useWizard`), the list of Stages, the line of mistakes (D-93, D-94) |
| `packages/web/src/fill/` | The saved progress and the words about where answers are kept (D-85). Later: the review Page, the closing Page, load as you scroll (D-82) |
| `packages/web/src/editor/` | Layout choice, Pages and Stages, the suggestion from 30 questions, the panel of inputs, the + places, the toolbar |
| `packages/web/src/components/Icon.tsx` | The hand-drawn icons (D-77) |
| `packages/web/src/styles.css` | Toolbar, panel, places, progress line. No inline styles |
| `packages/server/src/routes/`, `stores/` | Format 4 on read and write, half stars checked against the published version, E_LIMIT for Pages and Stages |
| `openapi.yaml` | `layout`, `level`, `review`, `closing`, `halfStars` and the new limits |
| `e2e/tests/wizards.spec.ts` and others | Browser tests of the layouts, the toolbar and the panel |

## 2. Tree

One map of items, as in D-03. A container has an optional `level`. The table below is the one rule for the move command, the validator and the import (D-79).

| Parent | May hold |
|---|---|
| Root, layout `all` or `scroll` | Sections, questions, information texts |
| Root, layout `wizard` without Stages | Pages only |
| Root, layout `wizard` with Stages | Stages only |
| Stage | Pages only |
| Page | Sections, questions, information texts |
| Section | Questions and information texts |

A Page or a Section may hold 0 children while the designer works. Publish asks for at least one question in all. Answers, data names and the CSV stay flat, because only questions have them.

Changing the layout is one command and one step of Undo. To `wizard`: each Section of the root becomes a Page, or the loose questions become one Page, and F-EDT-02 offers one Page per Section when a Page is long. To `all` or `scroll`: the Pages are removed, their Sections stay, and questions that are in no Section become a Section with the title of the Page. If that gives more than 50 Sections, nothing changes and the editor says so. Stages are removed, and the content of their Pages is handled the same way.

## 3. The fill page

`wizard.ts` is a pure module. Given the form, the answers and the open Page, it gives the visible Pages, the step and the count, the Page after and before, and the mistakes of one Page.

| Layout | What is drawn | What checks use |
|---|---|---|
| `all` | Every question | The whole form |
| `scroll` | `drawn` units (D-82) | The whole form |
| `wizard` | The open Page, the review Page or the closing Page | The whole form for Send, the open Page for Next |

- Next checks the open Page and shows its mistakes under the fields (F-WIZ-01). Back checks nothing. Choosing an answer changes no Page (F-WIZ-05).
- The focus goes to the title of the Page after Next and Back (F-WIZ-03). The title of the browser page is "Step 2 of 4: Your details" and the form title (F-WIZ-02).
- The line above the button ("3 answers need checking", "Go to the first one") is one element used by Send and Next (F-MSG-01). It is also the live region. A mistake goes away when its answer is right (F-MSG-02). It has a place of its own with a fixed height so that no button moves between press and release (F-TST-04, D-53).
- The progress key `pf-wizard:<form>:<version>` holds the open Page and the completed Stages (D-85). Answers stay in the draft of Part 1.
- Send posts one response with every visible answer. The server checks the whole form with the published version and trusts no step (F-WIZ-04).

## 4. The editor

- A "Layout" block with the two choices, and under the first the two ways to load. The suggestion from 30 questions is a text with the three steps in the order of F-LYT-03, and it never acts alone.
- Pages and Stages are rows in the outline with Add, Rename, Move, Copy, Delete. A question moves into a Page with the Part 2 command. Preview shows the chosen layout (F-EDT-04).
- The inputs panel on a wide screen and the + at each place use the move command: a new question is added, then moved to the place in the same step of Undo (F-PAL-01, F-PAL-02). The panel makes room for an open question by taking a narrower column, and the form keeps its width (F-PAL-03).
- The toolbar holds form actions, and item actions stay on the item (D-87). The icons are in `Icon.tsx` (D-77).

## 5. Security

Every new text is plain text: titles of Pages and Stages, information text, declaration, closing text. The mark for an earlier answer is replaced by plain text. The import and the server refuse a tree that breaks the table of section 2, a Page count over 20, a Stage count over 10 and a `layout` outside the three values. Text goes through the same checks for NUL and broken characters as other text. No new package, no inline style, no new address (D-77, D-82).

## 6. Tests

The layouts are tested with one helper that fills the same answers in each layout and compares the response (F-TST-01). The timing of F-TST-02 is a Chromium test with a slowed processor and the longest allowed form, and the number goes into this file when it is measured. The attack tests (`hostile.spec.ts`) and axe (`a11y.spec.ts`) get a loop over the layouts (F-TST-03). The jsdom tests cover the pure steps and the screens, and the e2e tests cover the real click (F-TST-04), the keyboard, print, the reload and 320 px.
