# Part 5: Long forms and wizards, requirements

Refers to `SPEC.md` (the section "Part 5: Long forms and wizards") and does not change it. This file holds the text of every F-ID of Part 5, the decisions that complete them (D-76 to D-86 in `DECISIONS.md`) and the tests. Format of a requirement: WHEN or IF, THE system SHALL. Scenarios are in `features/wizards.feature`. Numbers are never reused.

## Words

| Word | Meaning |
|---|---|
| Section | A group of questions with a title, one level deep. Built in Part 2 |
| Page | One screen of a form, with Next and Back. It holds Sections and questions |
| Stage | One or more Pages completed together. It has a title and is saved when completed |
| Wizard | A form shown Page by Page. With Stages, every Page is in one Stage |

## Limits

| Limit | Value | Error |
|---|---|---|
| Questions of a form | 100 | E_LIMIT |
| Sections of a form | 50 | E_LIMIT |
| Pages of a form | 20 | E_LIMIT |
| Stages of a form | 10 | E_LIMIT |
| Questions from which the editor suggests a shorter or split form | 30 (D-54) | none |
| Questions drawn at a time by "Load as you scroll" where there are no Sections | 10 | none |

## Layout

- F-LYT-01. WHEN the designer chooses "One long page" or "Wizard: one Page at a time" under "Layout" THE editor SHALL change the layout at any time and lose no question, condition or data name. In a Wizard only the open Page is drawn.
- F-LYT-02. THE fill page of one long page SHALL have two ways to load. "Load all" is the default and draws every question at once. "Load as you scroll" draws the first questions and the next ones before the person reaches the end.
- F-LYT-03. WHEN a form has 30 questions or more THE editor SHALL suggest, in this order: remove a question that nobody needs, split the form into Sections or a Wizard, and only last "Load as you scroll", which helps the phone and not the person. It SHALL never change the layout by itself.

## Load as you scroll

- F-LOD-01. THE form SHALL still be fetched once, as one JSON. Only the drawing on the screen waits.
- F-LOD-02. THE page SHALL draw whole Sections, or 10 questions at a time where there are no Sections. What is drawn stays drawn.
- F-LOD-03. Checks, conditions, required questions and Send SHALL use the whole form, never only the drawn part. A mistake in a part that is not drawn yet draws it and goes there.
- F-LOD-04. THE page SHALL work with the keyboard and a screen reader, say how many questions there are, and have a button "Show all questions" that draws the rest, also for searching in the page. Printing draws all.
- F-LOD-05. Typed answers SHALL stay after a reload, as now.

## Wizard

- F-WIZ-01. WHEN the person presses Next THE page SHALL check the open Page and show its mistakes under the fields. Back SHALL never check and never lose anything.
- F-WIZ-02. THE page SHALL show progress in words, such as "Step 2 of 4", with the title. Steps hidden by a condition are not counted. The step and the title are also in the title of the browser page.
- F-WIZ-03. After Next and Back THE focus SHALL go to the title of the Page.
- F-WIZ-04. Everything SHALL be sent once, at the end, as one response. The server checks the whole form again and trusts no step.
- F-WIZ-05. Choosing an answer SHALL never move to the next Page or send the form by itself (WCAG 2.2 3.2.2). Only Next and Send do.
- F-STG-01. WHEN a Stage is completed THE page SHALL save it on this device. It can be opened again and changed until the form is sent. After a reload the person continues at the same Page. THE page SHALL say where the answers are kept (in this browser, on this device) and until when (until the form is sent, or until the browser data is cleared). The key and the text are in D-85.
- F-CND-09. Conditions SHALL work for Sections, Pages and Stages too, and only on earlier questions. What is hidden is not required, not sent and not stored.

## Mistakes on long pages and Wizards

- F-MSG-01. WHEN Send or Next finds mistakes THE page SHALL show, above the button, a visible line such as "3 answers need checking" with a button "Go to the first one" that moves the focus to it. A hidden part is drawn first (F-LOD-03). The line is also read by a screen reader. The sentence for screen readers that exists today stays.
- F-MSG-02. A shown mistake SHALL go away as soon as its answer is right. Nothing that was typed is lost.

## Editor

- F-EDT-01. THE designer SHALL be able to add, rename, move, copy and delete Pages and Stages, and move questions between them with the same move command as in Part 2.
- F-EDT-02. Splitting a long Page SHALL suggest one Page per Section.
- F-EDT-03. WHEN the designer goes back to one long page THE editor SHALL keep the Sections. Questions of a Page that are in no Section become a Section with the title of that Page, because Sections are one level deep. If that would make more than 50 Sections, the change waits and says so.
- F-EDT-04. Preview SHALL show the chosen layout.

## Data and limits

- F-FMT-01. Pages and Stages SHALL be containers in the same map of items. The form format gets a new number, 4. Older forms are converted to "One long page, load all" (D-79, D-80, D-81).
- F-FMT-02. THE layout SHALL be frozen with the published version.
- F-FMT-03. Responses, CSV and data names SHALL stay flat.
- F-FMT-04. THE limits SHALL be 100 questions (as now), 50 Sections (as now), 20 Pages and 10 Stages. More gives E_LIMIT, and a JSON file over a limit is refused.

## Declaration, review, information

- F-DCL-01. A declaration Page SHALL hold the text, "I agree", and full name and date if wanted. Its wording is frozen with the published version. A scan that holds words like "I declare" suggests this page (D-84).
- F-RVW-01. A Page to check all answers before sending SHALL show every answer with "Change", and after the change the person comes back to this Page. A completed Stage does not show its answers again. Only the Page to check answers does (D-76).
- F-INF-01. THE form SHALL have information text and a closing Page. An earlier answer can be shown inside a later text. The closing Page says that it worked and what happens next, in the designer's words, with the default "Your answer was sent." The help line of an information text says: give the time it takes only if somebody measured it, and say what to have at hand (D-64 for the reference) (D-84).

## Tests of the layouts

- F-TST-01. Every layout SHALL give the same response for the same answers.
- F-TST-02. 100 questions SHALL work in all layouts. The time until the first question can be used is measured on a slow phone, with the longest allowed form, and written down.
- F-TST-03. THE attack tests and axe SHALL run on every layout.
- F-TST-04. A test with a real click SHALL show that a mistake appearing does not move a button between press and release (as D-53 for the editor).

## Add an input at a place

- F-PAL-01. On a wide screen THE inputs SHALL stand in a panel beside the form, each with its picture and name. An input is dragged to a place between two questions, into a Section, a Page or a Stage, and dropped there. The places light up as when a question is moved, and it is the same move command and one step of Undo.
- F-PAL-02. On every screen THERE SHALL be a + between two questions, and at the start and the end. It opens the Add question list, and the new question lands exactly there. Nobody has to drag.
- F-PAL-03. WHEN a question is open on a wide screen THE panel of inputs SHALL make room for it. The form itself never becomes narrower than it is today.
- F-PAL-04. "Add question" SHALL stay and add at the end. The limit of 100 questions counts for every way.

## Toolbar with icons

- F-TLB-01. THE actions of a form SHALL stand in one toolbar of one line that stays at the top while the page scrolls, also at 320 px.
- F-TLB-02. An icon SHALL stand alone only where nearly everybody knows it: Undo, Redo, Preview, Copy, Delete, Move up, Move down, More. Publish stays a word. Everything else has an icon and a word. Which actions are form actions and which are question actions is D-87.
- F-TLB-03. Behind More, each with icon and word: Close automatically, Close form now, Export form, History, and Delete form last and apart from the others. Responses stays visible once the form was published. "Closing and limit" becomes "Close automatically" everywhere (button, heading, documents, tests), with one line under the heading: "The form stops taking responses at a date, after a number of responses, or whichever comes first." "Close form" becomes "Close form now". "Save as file" becomes "Export form", and "Open a file" in the list of forms becomes "Import form". The button for responses stays "Export CSV".
- F-TLB-04. An icon alone SHALL have a name for a screen reader, and the name shows on hover and on keyboard focus. Each target is at least 44 px. Delete asks or can be undone, as today.
- F-TLB-05. THE save state ("All changes saved") SHALL stay as words.
- The icons come from hand-drawn SVG in the app (D-77). The choice and where each is used go into `UIUX.md`.

## Address

- F-ADR-01. THE country field of an address SHALL show the country without the calling code ("Singapore", not "Singapore (+65)"). The phone keeps the code.

## Half stars

- F-RAT-01. A star rating SHALL have a switch "Allow half stars" in the editor, beside "Number of stars". It is off at first, and a form without the setting keeps whole stars.
- F-RAT-02. WHEN the switch is on, a tap on a star SHALL give that whole star, a tap on the same star again half a star less, and one more tap the whole star back. Each target stays 44 px. A line under the question says: "Tap the same star again for half a star". The smallest answer is 0.5.
- F-RAT-03. THE arrow keys SHALL move by half a star. A half star is drawn as half a shape and not only by colour, and a screen reader hears "3.5 of 5 stars".
- F-RAT-04. THE answer SHALL be stored as text, such as "3.5" (D-83). The server takes halves only when the published version allows them. The CSV and the overview show the halves.
- F-RAT-05. THE setting SHALL belong to form format 4. Turning it off changes only versions published later, and given answers stay as they are.

## Tests

One test ID for each F-ID, so every F-ID has a scenario in `features/wizards.feature` and later one passing test. A test may carry several IDs. The IDs avoid the numbers already used in Parts 2 and 3 (T-CND-001 to T-CND-012, T-FMT-001 to T-FMT-003, T-ADR-001 to T-ADR-003, T-RAT-001).

| Test | F-ID | Layer (where it will be) |
|---|---|---|
| T-LYT-001 to T-LYT-003 | F-LYT-01 to F-LYT-03 | core (layout change), web (editor panel, suggestion) |
| T-LOD-001 to T-LOD-005 | F-LOD-01 to F-LOD-05 | web (fill page, jsdom), e2e (scroll, keyboard, print) |
| T-WIZ-001 to T-WIZ-005 | F-WIZ-01 to F-WIZ-05 | web (fill page), server (one response), e2e |
| T-STG-001 | F-STG-01 | web (saved Stage, reload), e2e |
| T-CND-013 | F-CND-09 | core (conditions on containers) |
| T-MSG-001, T-MSG-002 | F-MSG-01, F-MSG-02 | web, e2e |
| T-EDT-001 to T-EDT-004 | F-EDT-01 to F-EDT-04 | core (commands), web (editor, preview) |
| T-FMT-004 to T-FMT-007 | F-FMT-01 to F-FMT-04 | core (format, migrate, limits), server, importExport |
| T-DCL-001 | F-DCL-01 | core, web |
| T-RVW-001 | F-RVW-01 | web, e2e |
| T-INF-001 | F-INF-01 | core, web |
| T-TST-001 to T-TST-004 | F-TST-01 to F-TST-04 | core (same response), e2e (timing, attacks, axe, real click) |
| T-PAL-001 to T-PAL-004 | F-PAL-01 to F-PAL-04 | web, e2e |
| T-TLB-001 to T-TLB-005 | F-TLB-01 to F-TLB-05 | web, e2e (320 px, axe) |
| T-ADR-004 | F-ADR-01 | web |
| T-RAT-002 to T-RAT-006 | F-RAT-01 to F-RAT-05 | core, web, server, e2e |

## Not decided here

The owner decides the rows of D-66 that stay as built, in the UI and UX step (D-78 names the one row that Part 5 changes). The timing of F-TST-02 is measured in CI on Chromium with a slowed processor, and a measurement on a real slow phone is a manual check by the owner.
