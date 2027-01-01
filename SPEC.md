# SPEC.md

The one master spec of Portable Forms. Each Part has a folder `.kiro/specs/part-N-<name>/` with `requirements.md`, `design.md` and `tasks.md`, written when that Part is built. They refer to this file and do not repeat it. When behaviour changes, in any Part, its documents change in the same pull request.

## Problem and users

A person wants to design a form once, keep it as JSON, and use it on the web and on a phone. Answers go to a SQL or NoSQL database, or stay in the browser of one device.

Users: the **designer**, who builds, publishes and reads the answers of a form, and the **respondent**, who opens a link and fills the form. Both are anonymous. The designer and the respondent may be the same person.

## Out of scope for the whole project

Scoring, themes, login, payments, passwords or card numbers as input, mapping to existing tables, several people editing live, a store app.

## Choices for the work

- The work is cut by feature. The areas are forms, questions, conditions, fill, answers and storage.
- One branch `part-N-<name>` and one pull request hold a whole Part, because the batches of a Part are only useful together. Nothing is merged before its Part is reviewed.

## Parts

### Part 1: Start to end

The smallest version that works from start to end.

- A list of forms. Create, edit, publish, close and delete a form.
- Add, edit, copy and delete questions. Order them with up and down buttons. Undo. The form saves by itself and shows whether everything is saved.
- Five inputs: short text, message box, email, single choice (radio), multiple choice (checkboxes). At most 100 questions. The count is shown from 80.
- Text is checked when it comes in, stored unchanged, shown only as text, and never put into HTML, SQL, a database operator, a link or a spreadsheet formula. `5 < 7` and `O'Neil` stay as typed (D-43, T-SEC-010, T-SEC-011).
- Phone: a list of short rows. A tap opens the question over the whole screen. Wide screen: the question stands beside the list.
- A question is shown always, or only when an earlier answer "is one of these", "is none of these" or "is given". "Is none of these" waits for an answer: while the earlier question has no answer, the question stays hidden. Chains work. A hidden question is never required, sent or stored, and the server refuses an answer to it. What was typed comes back when the question is shown again.
- A data name follows the label until the question has been published once. From then on the name belongs to that question for good, also after the question is deleted: a new question with the same label gets the next free name (`mail_2`). A name published for one question is never given to another, and a deleted question that returns keeps its name. The form keeps these names in `frozenNames`, which the store owns and a client cannot change.
- Each option has a value made from its label (`18 or over` becomes `18_or_over`, it may start with a digit). The value follows the label until the question has been published, then it is frozen and never used again in that question, also after the option is deleted. Answers hold values. Conditions keep option ids.
- In the editor a conditional question is indented and a line ties it to the question above, in words such as: If "Did you enjoy it?" is No. Deleting or moving the earlier question is allowed. The editor says what is affected, and publishing waits until it is corrected.
- A new question and a new option show an empty field with the placeholder "Untitled question" or "Option 1", so nothing has to be deleted before typing. Clearing the field brings the placeholder back. Publish refuses a question that still has no text and names it ("Question 2 has no text yet."), because its data name would be frozen for good as `untitled_question`. Publish also refuses a choice with fewer than 2 options with a text, and an option without a text, with a sentence such as "Question 2 needs at least 2 options." The server and the device refuse the same way (T-FRM-014). The editor opens the first unfinished question, marks each empty field with a red edge and a sentence under it ("Give this question a text before you publish.", "Fill in this option or remove it.", or "Fill in this option. At least 2 are needed." when the choice has only 2 options, and "Add at least 2 options." when it has fewer), repeats the refusal of the core under the question's row in the list, moves the focus to the first empty field, and clears each message when its field is filled (T-QST-013). The same marks show earlier, when a field is left (F-QST-09): a field that was left empty is marked at once with the same sentence, a field that was never left is not, and nothing turns red while the first text is typed. Which fields were left is a state of the screen. It is not stored in the form and is gone after a reload. "Back to the list" does not leave a question that has no text, a choice with fewer than 2 options with a text, an empty option or a refused limit: the question stays open, every mistake shows, and the focus goes to the first one. "Delete question" always works, and Undo brings the question back. The draft is saved with these mistakes, and Publish still checks everything (T-QST-015 to T-QST-020). A text that starts like a placeholder keeps every letter while it is typed: "Untitled question about food" and "Option 2 with rice" are not cut (T-QST-014). An option named only "Option" and a number still counts as empty and Publish refuses it (D-44).
- Fill page: one long page, opened by a link. Short options of a choice question stand side by side in columns, as many as the screen has room for. One long option (over 30 letters) puts all one below the other. All mistakes show at once, each under its own field with a red edge. An empty required field says "This field is required." There is no list of mistakes: a screen reader hears the number ("Please check 3 answers before sending."), and Send moves the page and the focus to the first mistake (T-FIL-002). An email address must follow the rule of the HTML standard, with no dot at either end or doubled before the @ and a domain ending of 2 or more letters (T-INP-010). A form that was published before keeps the rule it was published with. Nothing typed is lost after a mistake, a reload or a lost connection.
- Versions: publishing saves a numbered copy of the form that never changes. An old answer keeps the version it was given for, and whoever began a form with version 1 finishes it with version 1. Changes to the form reach the link only after publishing again. Part 1 has no edit history, only the published versions.
- Responses are listed newest first, with labels. One response can be deleted. The designer reads "responses" (what was sent), a person who fills in a form reads "answer" (one reply to one question), and the API and the code keep the name `answer` (D-42). The button Responses shows once the form was published.
- Two ways to run: with the server and a database, or on the device only, where forms and responses stay in the browser. The second is published on GitHub Pages after a merge to main, so that it opens on an iPhone.

Done when: every F-ID of Part 1 (list below) has a scenario and a passing test, the checks named under "Checks on every pull request" pass, and PROGRESS.md names what is done and open.

### Part 2: Full editor

The details, F-IDs and tests are in `.kiro/specs/part-2-full-editor/`.

- Sections that open and close. A section is one level deep, sits in the top container and holds questions only. A form has at most 50 sections and still at most 100 questions in all. Open or closed is a state of the screen and is not stored in the form. A section has no data name and no answer: answers stay flat. Copy one of my forms as a start: a new draft with a new id and the title "Copy of ...", without published version, frozen names, responses, closing date and response limit.
- Drag and drop. Holding a question lights the places between the rows, and nothing else on the page moves: the rows keep their size, no section opens, and the bars "Moved" and "Choose a place" lie over the lower edge of the screen. A finger pulls the handle (44 px wide) at once or rests on it for 250 ms, a label follows it, the nearest place is marked, and the page scrolls near its edges. A drop up to 64 px above or below a place, or 30 px beside it, counts for it. The question lands with a short movement, and an Undo button appears.
- Pick up and place without dragging: tap Move, the list shrinks to short rows, every possible place lights up, tap one. It works with the keyboard too. Dragging, this and the up and down buttons use one move command. A move is never refused because of a condition: the editor says which questions now depend on a later one.
- The Add question menu is a list. Each row shows a small picture of the control, the name of the input and one help line: "Short text", "One line, such as a name"; "Message box", "Several lines of text"; "Email", "Checks that it looks like an email address"; "Single choice", "People pick one answer" (round buttons); "Multiple choice", "People pick one or more answers" (tick boxes). The whole row is one tap of 44 px or more. The picture and the help line are columns of the table of inputs in the editor, so an input of a later Part cannot be added without them.
- Limits of a question, all optional, in a section "Limits" that is closed at first. Short text and message box have a fewest and a most characters (`minLength`, `maxLength`). Without `maxLength` the most is 500 for short text and 5000 for a message box, the editor shows that number, and a setting cannot go above it. A multiple choice question has a fewest and a most choices (`minChoices`, `maxChoices`, F-TYP-03). The fill page says the limit before anything is typed ("At most 100 characters", "Choose at most 3."), counts while typing (the number on the screen changes at once, and only the text for a screen reader waits 800 ms, Part 3), and never cuts what was typed or pasted. A mistake says by how much: "2 characters too many", "3 more characters needed". A fewest counts only when something was answered: an optional question may stay empty. Characters are counted by Unicode code points, so an emoji is one, in the browser and on the server, by one function of core. The limits are part of the form JSON and of each published version. A form made with Part 1 has none and opens as before, without a format step. The editor refuses limits that nobody could meet, with a sentence: a fewest above the most, a number above the cap, a fewest above the number of options, a most below 1.
- Change the input type, only between types that fit. In Part 2 these are: single choice and multiple choice into each other, short text and message box into each other, email into short text. Part 3 adds its types as rows of the same table (see Part 3). A change that loses a setting or a rule says so first and waits for a confirmation: the limits on the number of choices (multiple choice into single choice), the limit of 5000 characters (message box into short text, 500 remain), the email check (email into short text). A limit that the new type does not have is dropped after that notice, and Undo brings it back. A limit that both types have stays: short text and message box keep their fewest and most characters, but a most above 500 is dropped on the way to short text, as the limit of 5000 is. Multiple choice may have a smallest and a largest number of choices.
- History of edits for every form. Every saved change is kept with when it happened and, in words, what changed, such as "2 questions added, 1 moved". Changes without a pause of 10 minutes become one entry, and publishing always closes an entry. Published versions stand in the same list with their number.
- From the history: look at an older state as a working form, compare it with the current one (added, removed, changed, moved), and restore it. Restoring adds a new entry and never removes one. It changes only the draft, until the form is published again. Published versions, their answers and the frozen names stay as they are: a restored question gets its frozen data name, and a name that is frozen for another question is not taken. Undo stays separate from history.
- Limits of the history: all published versions and the last 50 other entries of a form are kept, and the screen says so. Deleting a form deletes its history. There is no login, so the history does not say who made a change. If the write of an entry fails, the save of the form stands and that change has no entry of its own until the next save.
- Storage of the history: its own table or collection, `pf_history`, added by a new numbered database step (step 2). Forms made with Part 1 still open and start with an empty history. It works the same in the on-device version.
- A working form from JSON: the form page is one component that needs only the JSON of a form and gives back the answers. It knows no editor, server or database. The preview, the fill page, the history view and the import all use it.
- History names a changed limit of a question in words, such as `Limits of "Name" changed`, or `Limits of 3 questions changed`. Export to a JSON file and opening it keep the limits.
- Save a form as a JSON file, and open a JSON file as a new draft with a preview. The file holds the form without id, revision, status, published version, frozen names and times. A wrong file is refused with the place and the reason, in fixed sentences. A file over 256 KiB, with more than 100 questions, 50 sections or 50 options in a question is refused. An older format is converted and a newer one is refused (E_FORMAT_TOO_NEW). Text in the file is only ever shown as text, and a key named `__proto__` or an item id that starts with two underscores is refused.
- QR code of the link, drawn as SVG and equal to the link that "Copy link" copies.
- CSV export of the responses (file name `<title>-responses.csv`), newest first, one column per data name after the columns `_id`, `_submitted_at` and `_version`. A cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a single quote in front, so a spreadsheet does not run it.
- A closing date (UTC time, between 2000 and 2100) and a limit on the number of responses (1 to 10,000). Both belong to the live form and take effect without publishing again. After the date an answer is refused with E_FORM_CLOSED, when the limit is reached with E_LIMIT. A stored answer sent again is still returned. The fill page shows the closing date and never the number of answers.
- The format number of a form is now 2. A form of format 1 is valid as it is, and older formats are converted on read.

Done when: every F-ID of Part 2 has a scenario and a passing test, the checks named under "Checks on every pull request" pass, and PROGRESS.md names what is done and open.

### Part 3: All other inputs without files

One Part, one branch and one pull request. It is built in two steps, simple inputs first and the rest after them, but it has one set of documents, in `.kiro/specs/part-3-inputs/`. The requirements are F-INP-01 to F-INP-16, F-SUG-01, F-TYP-04, F-LIM-07, F-ADD-03, F-OVW-01, F-CND-08, F-HIS-07, F-IMP-05, F-CSV-02 and F-ATK-01.

**Inputs.** There are 15 new inputs: phone (with a country), address, web address, number (with a unit such as SGD or %), yes/no, dropdown with search, star rating, "I agree" tick box, slider, range slider, date with calendar, date range with calendar, time, date and time, and ranking. With the 5 inputs of Parts 1 and 2 (short text, message box, email, single choice, multiple choice) that makes 20 inputs.

**The counter, carried over from Part 2.** The character counter on the fill page changes at once while typing. Only what a screen reader hears waits for a pause of 800 ms, so the visible number and the spoken one are two elements: the visible one is not a live region, and the spoken one is a polite live region that is hidden from the eye. T-LIM-003 and its rule in Part 2 say this. A question without a limit of its own keeps showing no hint.

**Limits, as in Part 2** (said on the fill page before typing, refused in the editor when nobody could meet them, dropped with a notice on a type change).

- Number: the smallest, the largest and the number of decimals.
- Star rating: from 3 to 10 stars.
- Phone and web address: a fixed most, shown in the editor. A phone also has a start country (F-INP-15).
- Address: a fixed most for each part, shown in the editor, and a kind, Singapore or any country (F-INP-16).
- Slider and range slider: the smallest, the largest and the step.
- Date, date range, and date and time: the earliest and the latest.
- Time: the earliest and the latest.
- "I agree" is never ticked in advance.
- Slider and range slider also have a number box and start empty, so "not answered" never looks like an answer.
- Dates can always be typed beside the calendar.
- Ranking works by dragging and with buttons.

**Checks.** The rules are the same in the browser, on the server and in the JSON Schema. The message is in red under the field.

- Phone (F-INP-01, F-INP-15): a country field and a number field. The number has a length that is possible for the country, checked with the package libphonenumber-js (D-51). It is stored as one text in international form, a + and 7 to 15 digits (E.164), for example `+6561234567`. Spaces, hyphens, dots and brackets may be typed and are not stored. Nothing is reformatted while typing. Whether the number is in use is never checked.
- Address (F-INP-16): an object of fixed parts (D-52). Singapore: block or house number and street, unit number (optional), building name (optional), and a postal code of 6 digits (spaces ignored). Any country: country, address (one box of up to 5 lines) and postal code (optional). When the question is required every part that is not optional is needed. When it is not required the parts are all empty or all complete. Each error stands under its own field. An address is never looked up and never called verified.
- Web address: only http and https, with a domain. Never `javascript:`, `data:` or `file:`. It is shown as text and never as a link.
- Number: a plain decimal, no letters, no "1e5". A comma or a dot, as typed in the language of the browser, is understood. A doubtful one such as 1,234 is asked about.
- Yes/no, dropdown and rating: only a value that exists.
- "I agree", when required, must be ticked.
- Dropdown and ranking need at least two options with a text, like the choices.
- Date: a real calendar day, also 29 February, stored as YYYY-MM-DD.
- Time: 00:00 to 23:59.
- Date and time: with its time zone.
- Date range: the end is not before the start.
- Slider and range slider: inside the limits and on a step, and the lower value is not above the upper.
- Ranking: every option exactly once.

**Text and attacks.** For every new input text stays text. The new inputs are added to the attack tests T-SEC-010 and T-SEC-011, and for an address each part gets an object, a list and a very long text. Phone numbers and addresses are personal data (SECURITY.md). What people write is stored unchanged.

**The editor.** It suggests a control and the designer decides: two options suggest single choice or yes/no, few options single choice, many options dropdown.

**Type changes** (D-24, rows added to the table of Part 2). Dropdown, single choice and yes/no change into each other, and yes/no needs exactly two options. Email and phone can become short text, and an address can become a message box. The notice says that the parts become one text. Number, slider and rating change into each other. Date can become date and time. A change that loses a setting says so first and waits for a confirmation, as in Part 2.

**Everywhere else.** The new inputs join the conditions, the words of the history, the JSON file, the CSV file and the Add question list, each with a picture and a help line. A condition on an address can only ask whether it is given. The CSV file has one column for each part of an address, for example `home_address.postalCode` (the data name has no dot). The overview of the responses counts phone and address answers and never lists a number or an address.

**Phone and address on the fill page.** The country field works like the dropdown with search and finds a country by its name, its short name (ISO) or its calling code, for example "Singapore (+65)". It shows no flags. A number that starts with + or is pasted with its country code sets the country field, and a code that several countries share, such as +1, keeps the chosen country when the number fits it. Fields stand one under the other at 320 px. Autocomplete and the keyboard follow the HTML standard (see UIUX.md).

**Overview.** An overview of the answers per question.

Done when: every F-ID of Part 3 has a scenario and a passing test, the checks named under "Checks on every pull request" pass, and PROGRESS.md names what is done and open.

### Part 4: Scan a paper form

- Scanning is optional. A new form starts empty, from a scan, or as a copy.
- The user takes a photo or picks a picture or PDF. Everything runs on the device and nothing is uploaded. No LLM. Computer vision finds the fields, text recognition reads the labels, own rules choose the input type. First candidates: the model nutrientdocs/form-field-v1-nano (Apache-2.0, ONNX) with onnxruntime-web, and tesseract.js. Licence and size are checked again before use.
- Before reading, the page says when the picture is blurred, dark or cut off, and straightens it.
- A review page follows, because errors are expected. The scan with numbered boxes stands beside the questions, and on a phone above the current question. Uncertain ones are marked "Please check" and come first. The user corrects the text beside the enlarged part of the scan, changes the type with one tap, taps the scan to add a missed field, and can remove, merge or split. Text that fits nowhere is listed as "Not used". When nothing was found: try again or start empty.
- Own rules choose the input type from the label: a label such as "Mobile" or "Phone" suggests the phone input, and "Address" suggests the address input.
- The result opens in the editor as a normal form. Publishing waits until every mark is checked. The scan is deleted afterwards.
- The accuracy is measured on forms made for this project. The real numbers are published, poor ones too.

### Part 5: Pages and stages

- Several pages, and stages that are completed and saved by themselves. A form can change from one long page to pages without being built again. Pages are suggested when a form gets long.
- Conditions also for sections, pages and stages.
- A declaration page: the text, "I agree", and full name and date if wanted. Its wording is frozen with the published version. A scan that holds words like "I declare" suggests this page.
- A page to check all answers before sending. Information text and a closing page. An earlier answer shown inside a later text.

### Part 6: Files

- File or photo upload, picture choice, drawn signature. That makes 23 inputs.
- Files are kept apart from the answers, in a folder or S3-compatible storage. The answer holds only the id. The real type, size and number are checked. Names are random, and a file is never run or shown as a page.

### Part 7: More databases and embedding

- At least MySQL and DynamoDB, with the same tests as the others.
- Use of a form inside another website.
- A signed notice to another system when an answer arrives.

## Checks on every pull request

One workflow, on pull requests and on main, with three checking jobs: `test` (types, lint, build, unit tests, `npm audit`, the two scripts in `scripts/`), `db-tests` (all tests with PostgreSQL and MongoDB) and `e2e` (one job that runs end-to-end tests with axe in all four projects: Chromium and WebKit at phone and desktop size). A fourth job, `pages`, publishes the on-device version from main only. Nothing more. Lifecycle rows that are left out stay "open" with the reason.

## Rules for everything

- Tests are never weakened, skipped or deleted, and CI is never edited to make a check pass. No secrets anywhere.
- Exact package versions. Every package is recorded in DECISIONS.md with version, licence and reason.
- Own design, names and texts. No invented people, ratings or addresses. Everything works without dragging and with the keyboard.
- No screen shows the word "demo" or the words "Form Builder".

## Requirement IDs of Part 1

The text of each requirement is in `.kiro/specs/part-1-start-to-end/requirements.md`.

| Area | F-IDs | Topic |
|---|---|---|
| FRM | F-FRM-01 to F-FRM-06 | List, create, edit, publish, close, delete a form |
| QST | F-QST-01 to F-QST-08 | Add, edit, copy, delete, order, undo, limit, autosave |
| LAY | F-LAY-01 | Phone and wide layout of the editor |
| CND | F-CND-01 to F-CND-07 | Conditions, hidden questions, editor cues, schema |
| FIL | F-FIL-01 to F-FIL-07 | Fill page, mistakes, kept input, repeat send, closed form, versions, options in columns |
| ANS | F-ANS-01 to F-ANS-02 | List and delete responses |
| STO | F-STO-01 to F-STO-06 | Server mode, device mode, store contract, format version, migrations, Pages |

| Non-functional | Topic |
|---|---|
| NF-SEC-01 to NF-SEC-06 | Host and Origin, CSP, input shape, size limits, log hygiene, loopback |
| NF-A11Y-01 | Keyboard and axe |
| NF-PERF-01 | Only the changed field redraws |
| NF-DATA-01 | Same id order in PostgreSQL and MongoDB |
| NF-API-01 | Responses match openapi.yaml |
| NF-SUP-01 | Exact versions and audit |

## Requirement IDs of Part 2

The text of each requirement is in `.kiro/specs/part-2-full-editor/requirements.md`.

| Area | F-IDs | Topic |
|---|---|---|
| SEC | F-SEC-01 to F-SEC-04 | Sections: add, rename, delete, open and close, fill page |
| CPY | F-CPY-01 | Copy a form |
| MOV | F-MOV-01 to F-MOV-05 | One move command, possible places, pick up and place, drag and drop, up and down |
| TYP | F-TYP-01 to F-TYP-03 | Allowed type changes, losses, limits on choices |
| HIS | F-HIS-01 to F-HIS-06 | Entries, coalescing, retention, list, older state, compare |
| RST | F-RST-01 to F-RST-02 | Restore, frozen names |
| PRV | F-PRV-01 to F-PRV-03 | The form page, preview, boundary |
| IMP | F-IMP-01 to F-IMP-04 | Save and open a JSON file, formats, text is text |
| CSV | F-CSV-01 | CSV export |
| QRC | F-QRC-01 | QR code |
| CLS | F-CLS-01 to F-CLS-03 | Closing date, response limit, what is shown |
| A11Y | F-A11Y-01 | Nothing behind an open question can be reached |
| ADD | F-ADD-01, F-ADD-02 | The Add question list, picture and help line of every input |
| LIM | F-LIM-01 to F-LIM-06 | Limits per question: set, said and counted on the fill page, one count, refused in the editor, type change, history and export |

Non-functional: NF-SEC-07 to NF-SEC-10, NF-PERF-02, NF-A11Y-02, NF-DATA-02, NF-API-02, NF-SUP-02.

## Requirement IDs of Part 3

The text of each requirement is in `.kiro/specs/part-3-inputs/requirements.md`.

| Area | F-IDs | Topic |
|---|---|---|
| INP | F-INP-01 to F-INP-07 | Phone, web address, number, yes/no, dropdown, star rating, "I agree" |
| INP | F-INP-08 to F-INP-14 | Slider, range slider, date, date range, time, date and time, ranking |
| INP | F-INP-15, F-INP-16 | Phone with a country, address |
| QST | F-QST-09 | Mistakes of a question show when a field is left, and Back waits for a complete question |
| SUG | F-SUG-01 | The editor suggests a control |
| TYP | F-TYP-04 | New rows of the type change table |
| LIM | F-LIM-07 | Visible counter at once, spoken counter after 800 ms |
| ADD | F-ADD-03 | Picture and line of each new input in the Add question list |
| OVW | F-OVW-01 | Overview of the answers per question |
| CND, HIS, IMP, CSV | F-CND-08, F-HIS-07, F-IMP-05, F-CSV-02 | Conditions, history words, JSON file and CSV for the new inputs |
| ATK | F-ATK-01 | Attack tests T-SEC-010 and T-SEC-011 for every new input |

## Error codes

Every error uses one shape, RFC 9457 `application/problem+json`, with a fixed `code`. The screen shows a plain sentence and no technical detail. The log holds no answers.

| Code | HTTP | Meaning |
|---|---|---|
| E_VALIDATION | 422 | A value or a form breaks a rule. The body lists each problem with its path. |
| E_BAD_REQUEST | 400 | The request is not readable: broken JSON, wrong shape, NUL or broken characters. |
| E_NOT_FOUND | 404 | The form, version or answer does not exist. |
| E_CONFLICT | 409 | The revision is stale, or an id is used with different content. |
| E_PRECONDITION_REQUIRED | 428 | A change came without the revision it is based on. |
| E_HIDDEN_ANSWER | 422 | An answer was sent for a question that is hidden by its condition. |
| E_FORM_NOT_PUBLISHED | 409 | The form has no published version yet. |
| E_FORM_CLOSED | 409 | The form is closed, or its closing date has passed, and it takes no more answers. |
| E_LIMIT | 422 | A count limit is reached, such as 100 questions, 50 sections, or the response limit of a form. |
| E_FORMAT_TOO_NEW | 422 | The stored or sent form has a newer format than this program knows. |
| E_HOST_FORBIDDEN | 403 | The Host or Origin header is not allowed. |
| E_BODY_TOO_LARGE | 413 | The request body is over the size limit. |
| E_UNSUPPORTED_MEDIA | 415 | The content type is not JSON. |
| E_RATE_LIMITED | 429 | Too many requests from this client. |
| E_INTERNAL | 500 | Anything unexpected. The body says nothing more. |

The order of checks on a request: host and origin, size, content type, rate, JSON shape and characters, existence, revision, a stored answer with the same id and content (returned as it is, also after the form closed or is full), state (closed by the designer, closing date passed, published), the response limit (E_LIMIT), rules. A second count after the write removes an answer that took a place over the limit.

## Known limitations of Part 2

- No login. The server answers this computer only, unless opened on purpose (D-14). Anyone who can reach it can use it, and the history does not say who changed a form.
- Device mode keeps data in one browser. Clearing site data deletes it. A form can be saved as a JSON file and opened again. Answers can be saved as a CSV file. A file does not hold answers.
- Only five inputs exist in Part 2. Part 3 adds the others and rows of the type change table.
- No queue of answers while offline: a lost connection keeps the typed answer and Send is pressed again.
- The history keeps all published versions and the last 50 other entries. Older edits are gone.
- The response limit is checked by count after the write, so under very many simultaneous answers the last places are decided by the order of the count, and one answer may be refused although it arrived first.
- The QR code is checked by a test against its source text only. Reading it with a phone camera is a manual check (not run here).
- The drag needs pointer events. Pick up and place and the up and down buttons do the same without them.
- A finger drag is tested with real touch events in Chromium only. Playwright cannot send a moving touch in WebKit, so the iPhone browser is a manual check (not run here).
