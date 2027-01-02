# Part 2: Full editor, requirements

Refers to `SPEC.md` (scope of the Part, error codes, order of checks) and does not repeat it. Screens and journeys are in `UIUX.md` (J-11 onward). Decisions are in `DECISIONS.md` (D-22 onward). Each F-ID has scenarios in `features/*.feature` and tests in `design.md` section 10. The format of a requirement is the one of Part 1: WHEN or IF, THE system SHALL.

## Sections (SEC)

### F-SEC-01: Add a section   (Part 2)

- R1. WHEN the designer adds a section THE system SHALL add a container with an optional title to the top container, at the chosen place.
- R2. WHEN a form has sections THE system SHALL keep the order of questions as the order of reading: the questions of the top container and of each section, one after the other. "Earlier" in a condition means earlier in that order.
- R3. IF a form would get more than 50 sections or a section title of more than 200 characters THEN THE system SHALL refuse, returning E_LIMIT or E_VALIDATION.
- R4. A section holds questions only. IF a section would stand inside another section THEN THE system SHALL refuse, returning E_VALIDATION.

### F-SEC-02: Rename and delete a section   (Part 2)

- R1. WHEN the designer renames a section THE system SHALL store the new title.
- R2. WHEN the designer deletes a section without its questions THE system SHALL move its questions into the top container, in the place of the section and in the same order.
- R3. WHEN the designer deletes a section with its questions THE system SHALL delete the questions too, and the editor SHALL ask first and say how many questions go.
- R4. WHEN a question is deleted this way THE system SHALL leave questions that depend on it in place and report them like after any deletion (F-CND-05).

### F-SEC-03: Open and close a section   (Part 2)

- R1. WHEN the designer taps the title of a section THE editor SHALL open or close it. A closed section shows its title and the number of its questions.
- R2. THE state of open or closed SHALL NOT be stored in the form, so it does not change the revision or the history.
- R3. WHEN a question inside a closed section must be shown (a problem points to it, or it has just been moved there) THE editor SHALL open the section.

### F-SEC-04: Sections on the fill page   (Part 2)

- R1. WHEN a form with sections is filled THE fill page SHALL show each section with its title above its questions, and a section with no shown question SHALL not show its title.
- R2. THE answers SHALL stay flat, keyed by data name. A section has no data name and no answer.

## Copy a form (CPY)

### F-CPY-01: Copy one of my forms as a start   (Part 2)

- R1. WHEN the designer copies a form from the forms list THE system SHALL create a new draft with a new form id, the title "Copy of" followed by the old title (cut to 200 characters), revision 1, the same description, sections, questions, options and conditions.
- R2. THE copy SHALL have no published version, no frozen names, no answers, no history of the old form, no closing date and no response limit.
- R3. WHEN the copy is made THE history of the new form SHALL start with one entry, "Copied from" and the old title.
- R4. IF the old form has a newer format than this program knows THEN THE system SHALL refuse, returning E_FORMAT_TOO_NEW.

## Move (MOV)

### F-MOV-01: One move command   (Part 2)

- R1. WHEN a question is moved to a container and a position THE system SHALL change only the two lists of ids that hold it, and leave every item as it is.
- R2. WHEN a section is moved THE system SHALL allow places in the top container only.
- R3. IF the place does not exist, or is inside the item that is moved THEN THE system SHALL refuse, returning E_VALIDATION.
- R4. A move SHALL NOT be refused because of a condition. The editor reports the questions that now depend on a later one (F-CND-05).
- R5. THE up and down buttons, drag and drop, and pick-up-and-place SHALL all use this one command.

### F-MOV-02: Possible places   (Part 2)

- R1. FOR a question THE system SHALL list every place where it can be moved, as a container and a position, and not the place where it stands already.
- R2. THE list SHALL be the only source of what the editor lights up, so a place that is lit is a place that works.
- R3. FOR a section THE list SHALL hold the positions between the other sections and questions of the top container.

### F-MOV-03: Pick up and place   (Part 2)

- R1. WHEN the designer taps Move on a question THE editor SHALL light every possible place, shrink the list to short rows, and keep the picked question marked.
- R2. WHEN the designer taps a lit place, or moves to it with the keyboard and presses Enter THE editor SHALL move the question there, show "Moved" and an Undo button, and focus SHALL stay on the moved question.
- R3. WHEN the designer presses Escape or taps Cancel THE editor SHALL leave pick-up mode and change nothing.
- R4. THE whole flow SHALL work with the keyboard alone, and a screen reader SHALL hear the picked question, the number of places and the result.

### F-MOV-04: Drag and drop   (Part 2)

- R1. WHEN the designer holds a question and drags THE editor SHALL light the possible places and keep the rows at their size. The list SHALL NOT shrink, because the page must not move under the finger.
- R2. WHEN the question is dropped on a lit place THE editor SHALL move it there through the move command and show an Undo button for the move.
- R3. WHEN the question is dropped elsewhere, or the drag is cancelled THE editor SHALL change nothing.
- R4. THE order in the list SHALL be the same after a reload as after the drop.
- R5. WHEN a finger pulls the handle THE drag SHALL start at once, and it SHALL also start when the finger rests on the handle for 250 ms. THE handle SHALL refuse the touch itself so that a long press selects no text, and it SHALL be 44 px wide and high.
- R6. WHILE a question is dragged THE editor SHALL show a label with its name that follows the pointer, mark the nearest place, draw the places as thin lines between the rows (a section without questions keeps a field to drop into), and scroll the page by itself within 80 px of its top and bottom edge.
- R7. WHEN the question is dropped up to 64 px above or below a place, or up to 30 px to the left or right of it THE drop SHALL count for that place. A place that is not drawn does not count. A drop farther away changes nothing.
- R8. WHILE a question is held, dragged and dropped in the same list, nothing else on the page SHALL move: no heading, row, section or button changes its place on the screen, and no section opens by itself. The bars "Choose a place" and "Moved" lie over the lower edge of the screen and take no room in the page. Pick up and place with Move (F-MOV-03 R1) still opens the sections and shrinks the list.

### F-MOV-05: Up and down buttons   (Part 2)

- R1. THE up and down buttons of Part 1 SHALL stay, use the move command, and cross from the end of a section to the start of the next place of the same kind.
- R2. THE first question has no Up and the last has no Down, as in Part 1.

## Change the input type (TYP)

### F-TYP-01: Allowed changes   (Part 2)

- R1. THE system SHALL allow these changes of Part 1 inputs only: single choice and multiple choice into each other, short text and message box into each other, and email into short text.
- R2. THE changes SHALL be listed in one table, so that Part 3 adds rows and changes no code.
- R3. WHEN a question changes its type THE system SHALL keep its id, label, help, required, data name, options, condition and place.
- R4. IF the pair is not in the table THEN THE system SHALL refuse, returning E_VALIDATION, and the editor SHALL offer only the types that the table allows.

### F-TYP-02: Losses are said first   (Part 2)

- R1. WHEN a change would lose a setting or a rule (the limits on the number of choices when going from multiple choice to single choice, the text limit of 5000 characters and a most above 500 characters when going from message box to short text, the email check when going from email to short text) THE system SHALL return the list of losses before it changes anything.
- R2. THE system SHALL change the type with losses only when the caller confirmed them, and the editor SHALL say in words what is lost and ask.
- R3. A change without a loss SHALL need no question.
- R4. AFTER a change THE published versions, their answers and the frozen data name SHALL stay as they are.

### F-TYP-03: Limits on the number of choices   (Part 2)

- R1. A question of the type multiple choice MAY have a smallest and a largest number of choices, each a whole number from 1 to the number of options, smallest not above largest.
- R2. WHEN a version has such limits THE schema of its answers SHALL enforce them, and the fill page SHALL say "Choose at least 2 of these" or "Choose at most 3 of these".
- R3. IF a limit is above the number of options or the limits cross THEN THE system SHALL refuse the form, returning E_VALIDATION.
- R4. WHEN an option is deleted THE editor SHALL lower a limit that is now above the number of options and say so.

### F-TYP-04: Limits follow the type   (Part 2, add-on)

- R1. WHEN a question changes its type THE system SHALL drop the limits that the new type does not have (`minChoices` and `maxChoices` on the way to single choice) and list them as losses (F-TYP-02).
- R2. WHEN both types have a limit THE system SHALL keep it, except that on the way to short text a `maxLength` or `minLength` above 500 is a loss and is dropped.
- R3. Undo SHALL bring the dropped limits back with the type.

## Add question (ADD)

### F-ADD-01: The Add question list   (Part 2, add-on)

- R1. WHEN the designer chooses Add question THE editor SHALL show a list with one row for each input of the table of inputs.
- R2. EACH row SHALL show a picture of the control, the name of the input and one help line, SHALL be a single tap target of 44 px or more in height, and SHALL add a question of that input.
- R3. THE picture SHALL be drawn inside the project, hidden from a screen reader, and the accessible name of the row SHALL be the name followed by the help line.
- R4. THE list SHALL pass axe and work with the keyboard.

### F-ADD-02: Picture and help line belong to the input   (Part 2, add-on)

- R1. THE table of inputs in the editor (`KINDS`) SHALL hold for each input its name, its picture and its help line.
- R2. A test SHALL fail when an input type of core has no row, no picture or no help line, so an input of a later Part cannot be added without them.

## Limits per question (LIM)

### F-LIM-01: Set limits in the editor   (Part 2, add-on)

- R1. THE editor SHALL show a section "Limits", closed at first, in a question of the types short text, message box and multiple choice. Single choice and email have none.
- R2. Short text and message box MAY have a fewest and a most number of characters (`minLength`, `maxLength`), each a whole number from 1. Without `maxLength` the most is 500 (short text) or 5000 (message box). THE editor SHALL show that number.
- R3. Multiple choice uses `minChoices` and `maxChoices` of F-TYP-03.
- R4. An empty field SHALL mean no limit and remove the stored value.

### F-LIM-02: Said before, counted while typing, never cut   (Part 2, add-on)

- R1. WHEN a question has a limit THE fill page SHALL say it before anything is typed, such as "At most 100 characters", "At least 3 characters" or "Between 3 and 100 characters".
- R2. WHILE typing in a text question with a limit THE fill page SHALL show a counter such as "12 of 100 characters" that changes at once on every key (changed in Part 3). A second element, hidden from the eye, holds the same sentence in a polite live region and follows the text after a pause of 800 ms, so a screen reader hears it after a pause and not on every key.
- R3. THE fill page SHALL NOT cut typed or pasted text.
- R4. IF the text is over the most THEN the mistake SHALL say by how much ("Your answer is 2 characters too long"). IF it is under the fewest THEN it SHALL say "Your answer is 3 characters too short". One character is "Your answer is 1 character too long" and "Your answer is 1 character too short".
- R5. A fewest SHALL count only when something was answered. An optional question that is empty has no mistake from its fewest, and a required one has the mistake of F-FIL-02.

### F-LIM-03: One count in browser and server   (Part 2, add-on)

- R1. THE browser, the server and the device version SHALL check a limit by the same function of core.
- R2. Characters SHALL be counted by Unicode code points, after trimming as the answer is normalised. An emoji is one.
- R3. THE limits SHALL be in the form JSON and in every published version, and the schema of the answers of a version SHALL carry them. A version frozen before the limits keeps its schema.
- R4. A form made with Part 1 SHALL open and fill as before. Limits are optional and need no format step.
- R5. `openapi.yaml` and the validation of a saved or published form SHALL accept and check `minLength` and `maxLength`, and refuse them on any other type.

### F-LIM-04: The editor refuses limits nobody could meet   (Part 2, add-on)

- R1. IF the fewest is above the most THEN THE editor SHALL refuse it with a sentence beside the field, and save nothing of it.
- R2. IF a number is above the cap of the type (500 or 5000), or is below 1, THEN THE same SHALL hold.
- R3. IF the fewest choices is above the number of options, or the most choices is below 1, THEN THE same SHALL hold.
- R4. THE core command and the validation of the form SHALL refuse the same cases, returning E_VALIDATION.

### F-LIM-05: History and file   (Part 2, add-on)

- R1. WHEN a limit of a question changes THE history SHALL name it in words: `Limits of "Name" changed`, or `Limits of 3 questions changed`.
- R2. THE JSON export and the import SHALL keep the limits, and import SHALL refuse the same unmeetable limits as the editor.

### F-LIM-06: Later inputs   (Part 3, not built)

- R1. Part 3 inputs SHALL bring limits as SPEC.md lists them, with the same rules (said before, refused in the editor, dropped with a notice on a type change).

## History (HIS)

### F-HIS-01: Every saved change is kept   (Part 2)

- R1. WHEN a form is created, saved, published or restored THE system SHALL keep an entry with the time, its kind (create, copy, import, edit, publish or restore), a snapshot of the form, and a summary in words.
- R2. THE summary SHALL count what changed since the entry before, in words such as "2 questions added, 1 moved". Changes of title, description, closing date and limit are named too.
- R3. THE snapshot SHALL hold the form as saved, without the published version and the frozen names, which belong to the store. It keeps the closing date and the limit.
- R4. THE backend SHALL record the entry, so the server with a database and the on-device version behave the same (F-STO-01, F-STO-02).
- R5. IF recording the entry fails THEN THE form save SHALL stand, and the designer SHALL not be told of an error that is not theirs. The failure is counted in the log without content.

### F-HIS-02: Changes close together are one entry   (Part 2)

- R1. WHEN a change comes less than 10 minutes after the last change of the open edit entry THE system SHALL replace that entry's snapshot and summary and keep its start time.
- R2. WHEN a change comes 10 minutes or more after the last one THE system SHALL start a new entry.
- R3. WHEN a form is published THE system SHALL close the open entry and add a publish entry with the version number. A change after that starts a new entry.
- R4. A restore entry SHALL not take later changes either.

### F-HIS-03: What is kept   (Part 2)

- R1. THE system SHALL keep every publish entry and the newest 50 other entries of a form, and delete older ones when a new entry is added.
- R2. THE history screen SHALL say so in one sentence.
- R3. WHEN a form is deleted THE system SHALL delete its history.
- R4. THE history SHALL NOT say who made a change (there is no login).

### F-HIS-04: The list   (Part 2)

- R1. WHEN the designer opens the history THE system SHALL list entries newest first, each with the time, the summary, and for a publish entry its version number. The list is paged like the others.
- R2. A form made with Part 1 SHALL open with an empty history. The first write (save, publish or restore) adds two entries: the stored state as it was, in the words "State before the history began" and dated by the last save of the form, and then the change, whose words are made against that state.
- R3. WHEN there are no entries THE screen SHALL say "No changes are kept yet."

### F-HIS-05: Look at an older state   (Part 2)

- R1. WHEN the designer opens an entry THE screen SHALL show that state as a working form (the form page of F-PRV-01) beside the words "This is how the form looked at <time>".
- R2. THE view SHALL change nothing, and filling it in SHALL send no answer.

### F-HIS-06: Compare   (Part 2)

- R1. WHEN the designer compares an entry with the current form THE screen SHALL list what is added, removed, changed and moved, each with the label of the question or section.
- R2. A change names what changed (label, help, required, options, condition, type, limits, title).
- R3. WHEN nothing differs THE screen SHALL say "No differences."

## Restore (RST)

### F-RST-01: Restore an older state   (Part 2)

- R1. WHEN the designer restores an entry THE system SHALL make the snapshot the draft of the form, add a restore entry, and raise the revision by one.
- R2. THE system SHALL NOT remove any entry, version or answer.
- R3. THE editor SHALL say before it restores: "This replaces the draft. Published versions and answers stay. You can go back from the history."
- R4. IF the form has changed since the designer opened it THEN THE system SHALL refuse, returning E_CONFLICT.

### F-RST-02: Frozen names stay   (Part 2)

- R1. THE restore SHALL keep the form id, status, published version, frozen names, created time and revision rule of the form.
- R2. WHEN a restored question has a frozen name THE system SHALL give it that name, and its options their frozen values, also when the snapshot had other ones.
- R3. WHEN a restored question has a name that is frozen for another question THE system SHALL give it the next free name (`mail_2`).
- R4. THE editor SHALL list each name that was changed by the restore.
- R5. Undo after a restore SHALL NOT exist: the history is the way back, as Undo is separate from history (SPEC).

## The form page (PRV)

### F-PRV-01: One component   (Part 2)

- R1. THE form page SHALL be one component that takes the JSON of a form, optional first values and a function that receives the answers, and knows no editor, server or database.
- R2. THE fill page, the preview in the editor, the history view and the import preview SHALL all use it.
- R3. THE form page SHALL show mistakes, hidden questions, sections, limits of choices and the help texts as the fill page did in Part 1 (F-FIL-01 to F-FIL-03, F-CND-03).
- R4. THE form page SHALL take a read-only flag, with which nothing can be sent.

### F-PRV-02: Preview   (Part 2)

- R1. WHEN the designer opens the preview in the editor THE system SHALL show the draft as a respondent would see it, with Send off.
- R2. THE preview SHALL follow later edits of the draft.

### F-PRV-03: The boundary holds   (Part 2)

- R1. THE folder of the form page SHALL import only the core package and React.
- R2. A test SHALL fail when a file of that folder imports from the backend, the editor or the screens.

## Import and export (IMP)

### F-IMP-01: Save a form as a JSON file   (Part 2)

- R1. WHEN the designer saves a form THE system SHALL make a text file with the format number, title, description, sections, questions, options, conditions, closing date and limit, in a fixed order, and without revision, status, published version, frozen names, times and id of the form.
- R2. THE same form SHALL always give the same text.
- R3. THE file name SHALL be made from the title, with letters, digits, `-` and `_` only.

### F-IMP-02: Open a JSON file as a new draft   (Part 2)

- R1. WHEN the designer opens a file THE system SHALL check it with the rules of a saved form and show a preview (F-PRV-01) before anything is stored.
- R2. WHEN the designer accepts the preview THE system SHALL create a new draft with a new id, revision 1, and the history entry "Opened from a file".
- R3. IF the file is wrong THEN THE system SHALL refuse it and list each problem as a place and a reason, in fixed sentences that do not repeat the text of the file.
- R4. THE file SHALL be refused when it is over 256 KiB, is not JSON, is not an object, or has more than 100 questions, 50 sections or 50 options in a question.

### F-IMP-03: Formats   (Part 2)

- R1. A file of an older format SHALL be converted before the check.
- R2. A file of a newer format SHALL be refused, returning E_FORMAT_TOO_NEW, and shown as "This file was made by a newer version of Portable Forms."
- R3. A file without a format number SHALL be read as format 0, as a stored form is.

### F-IMP-04: Text is text   (Part 2)

- R1. EVERY text of the file SHALL be shown as text, never as HTML, a link or a style.
- R2. A key named `__proto__` anywhere in the file, and an item id that starts with two underscores, SHALL be refused with their place.
- R3. A round trip (save, open) SHALL give the same form apart from the new id, and the same answers SHALL pass the answer check of both.

## CSV export (CSV)

### F-CSV-01: Responses as a CSV file   (Part 2)

- R1. WHEN the designer exports THE system SHALL make a CSV file of all responses of the form, newest first, with one column per data name. The file is named after the form title and "responses", such as `lunch-order-responses.csv`.
- R2. THE first columns SHALL be `_id`, `_submitted_at` and `_version`. A data name cannot start with an underscore, so no question takes their place.
- R3. THE columns SHALL be the data names of the newest version in their order, then the names that only older versions have.
- R4. A cell SHALL hold the text the responses page shows (labels of options, several choices joined with `; `).
- R5. THE file SHALL follow RFC 4180: comma, CRLF, fields with a comma, quote or line break in quotes, quotes doubled.
- R6. A cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return SHALL get a single quote in front, so a spreadsheet does not run it as a formula.
- R7. WHEN there are no responses THE system SHALL make a file with the header row only.

## QR code (QRC)

### F-QRC-01: QR code of the link   (Part 2)

- R1. WHEN a form is published THE editor SHALL show a QR code of the fill link beside the link.
- R2. THE code SHALL be drawn as SVG elements, with no script, style attribute or image file, and have a text alternative "QR code of the link to this form".
- R3. THE code SHALL decode to exactly the link that "Copy link" copies.
- R4. A link that is too long for the code SHALL give a sentence and no code (not expected, the link has a fixed shape).

## Closing date and response limit (CLS)

### F-CLS-01: Closing date   (Part 2)

- R1. THE designer MAY set a closing date and time. It is stored as an ISO time text in UTC and shown in the time of the browser.
- R2. WHEN the time has passed THE system SHALL refuse new answers, returning E_FORM_CLOSED, and the fill page SHALL say that the form closed on that date.
- R3. A stored answer sent again with the same id and content SHALL still be returned (F-FIL-04), also after the closing date.
- R4. THE closing date SHALL take effect without publishing again, like Close form.
- R5. IF the date is not a valid time or is older than 2000 or later than 2100 THEN THE system SHALL refuse the form, returning E_VALIDATION.

### F-CLS-02: Response limit   (Part 2)

- R1. THE designer MAY set a largest number of responses, a whole number from 1 to 10,000. The editor calls it "Response limit" (D-42). A stored response is what a person sent, and it counts as one place.
- R2. WHEN the number of stored answers has reached the limit THE system SHALL refuse new answers, returning E_LIMIT, and the fill page SHALL say that the form is full.
- R3. WHEN two answers arrive at the same time and only one place is left THE system SHALL keep one and refuse the other, returning E_LIMIT.
- R4. A stored answer sent again SHALL still be returned (F-FIL-04).
- R5. WHEN the designer deletes a response THE place SHALL be free again.

### F-CLS-03: Said on the fill page and in the editor   (Part 2)

- R1. WHEN a form has a closing date or a limit THE editor SHALL show both in one place, with "Not set" as the empty state. The limit is worded as "Response limit" and "Largest number of responses".
- R2. THE fill page SHALL show the closing date while the form is open. It SHALL NOT show the number of answers so far.
- R3. THE public form reply SHALL say why a form is closed: closed by the designer, date passed or limit reached.

## Keyboard and focus (A11Y)

### F-A11Y-01: Nothing behind an open question can be reached   (Part 2)

- R1. WHEN on a phone an open question covers the list THE list, the Delete form button and the toolbar behind it SHALL be inert: no focus with Tab, no tap, hidden from a screen reader.
- R2. WHEN the question is closed THE list SHALL be reachable again and focus SHALL return to the row that was opened.
- R3. THE same rule SHALL hold for the history screen and the pick-up mode where they cover other controls.
- R4. THE rings of focus SHALL be visible on every control (carried from PROGRESS.md).

## Non-functional requirements

| ID | Requirement |
|---|---|
| NF-SEC-07 | Imported text: the file size is limited before it is parsed, texts are shown as text only, keys that change the prototype of an object are refused, and an error never repeats file text. |
| NF-SEC-08 | A CSV cell never starts a formula in a spreadsheet (F-CSV-01 R6). |
| NF-SEC-09 | History growth is bounded: all publish entries and 50 others per form, each entry no larger than a form (256 KiB). |
| NF-SEC-10 | Every id of an item of a form matches the id pattern and does not start with two underscores. |
| NF-SEC-11 | Text that looks like code is checked when it comes in, stored unchanged, and shown only as text. It never goes into HTML, SQL, a database operator, a link or a spreadsheet formula. An object, a list or a number in the place of a text is refused before any store is called (T-SEC-010, T-SEC-011, D-43). |
| NF-SUP-03 | Every package in `package-lock.json` has a licence from the list of `scripts/check-licences.mjs`, and CI fails when one does not. A licence of the list MPL-2.0 is allowed only for tools that are not shipped. CI scans the whole history of the repository for secrets (D-43). |
| NF-PERF-01 | (Part 1) Only the changed field redraws. It holds for the form page and with sections. |
| NF-PERF-02 | Recording history for a form of 100 questions takes under 50 ms in core. The CSV of 10,000 answers is made in under 2 s in core. Numbers are measured in the technical tests. |
| NF-A11Y-02 | Move, type change, history, import and export work with the keyboard and pass axe in chromium and webkit at phone and desktop size. The walk through every screen (T-A11Y-001, T-A11Y-002) has a time of 120 seconds, because axe runs on each of about 40 states. |
| NF-DATA-02 | The history has the same order and retention in PostgreSQL, MongoDB, memory and IndexedDB (shared contract suite, collection `history`). |
| NF-API-02 | The responses of the history endpoints match `openapi.yaml` (openapi.test.ts). |
| NF-SUP-02 | A new package has an exact version, a licence read with `npm view` and a row in DECISIONS.md. |
