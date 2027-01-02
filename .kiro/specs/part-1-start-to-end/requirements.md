# Part 1: Start to end, requirements

Refers to `SPEC.md` for scope, error codes and the order of checks. Screens are in `UIUX.md`. Each F-ID has scenarios in `features/*.feature` and tests in `design.md`.

## Forms

### F-FRM-01: List of forms   (Part 1)

- R1. WHEN the designer opens the forms list THE system SHALL show the forms newest first, each with title, status and response count ("1 response", "3 responses").
- R2. WHEN there are more forms than one page THE system SHALL return a cursor and show the next page on request.
- R3. WHEN there are no forms THE system SHALL show the empty state.

### F-FRM-02: Create a form   (Part 1)

- R1. WHEN the designer creates a form THE system SHALL store a draft with a client-made id, an empty list of questions and revision 1.
- R2. WHEN the same create request is sent twice with equal content THE system SHALL keep one form and answer both times with it.
- R3. IF the id exists with different content THEN THE system SHALL refuse, returning E_CONFLICT.
- R4. IF the title is empty or over 200 characters THEN THE system SHALL refuse, returning E_VALIDATION.

### F-FRM-03: Edit a form   (Part 1)

- R1. WHEN the designer changes the title, description or questions THE system SHALL store the change and raise the revision by one.
- R2. IF the change is based on an older revision THEN THE system SHALL refuse and keep the stored form, returning E_CONFLICT.
- R3. IF the change has no revision THEN THE system SHALL refuse, returning E_PRECONDITION_REQUIRED.
- R4. IF the form has a newer format number than the program knows THEN THE system SHALL refuse, returning E_FORMAT_TOO_NEW.

### F-FRM-04: Publish a form   (Part 1)

- R1. WHEN the designer publishes a valid form THE system SHALL freeze it as version n+1, with the schema of its answers, and set the status to published.
- R2. WHEN a later publish happens THE system SHALL keep every older version unchanged.
- R3. IF any condition points to a missing question or to a question that does not come before it, or a question has no text yet, or a choice question has fewer than two options THEN THE system SHALL refuse and list each problem, returning E_VALIDATION.
- R4. WHEN a question is published for the first time THE system SHALL fix its data name and its option values for ever, and record them in `frozenNames` of the form. The record is not part of the version's copy of the form.
- R5. THE system SHALL give a name that was ever published to that question id only. IF a saved form uses a frozen name for another question, or a frozen question has another name, THEN THE system SHALL refuse it, returning E_VALIDATION.
- R6. IF a question has no text, so that its label is still the placeholder "Untitled question" THEN THE system SHALL refuse to publish and name the question by its place in the list, such as "Question 2 has no text yet.", returning E_VALIDATION. Without it the data name would be frozen for ever as `untitled_question` (R4).
- R7. IF a choice question has fewer than two options with a text, or an option with no text, THEN THE system SHALL refuse to publish and name the question by its place, such as "Question 2 needs at least 2 options." or "Question 2 has an option without a text.", returning E_VALIDATION. The draft may have them. The server and the device refuse the same way, because both call `publishForm` of core (T-FRM-014). WHEN the designer presses Publish and something is unfinished THE editor SHALL open the first unfinished question, show "Please fill in this field" under each empty field (a red edge, and under a question in the list), move the focus to the first empty field, and clear each message as soon as its field is filled (T-QST-013).

### F-FRM-05: Close a form   (Part 1)

- R1. WHEN the designer closes a published form THE system SHALL set the status to closed and take no more answers.
- R2. IF the form was never published THEN THE system SHALL refuse, returning E_FORM_NOT_PUBLISHED.

### F-FRM-06: Delete a form   (Part 1)

- R1. WHEN the designer deletes a form after confirming THE system SHALL remove the form, its versions and its responses.
- R2. IF the form does not exist THEN THE system SHALL return E_NOT_FOUND.

## Questions and the editor

### F-QST-01: Add a question   (Part 1)

- R1. WHEN the designer adds a question THE system SHALL offer exactly five inputs: short text, message box, email, single choice, multiple choice.
- R2. WHEN a question is added THE system SHALL place it at the end, or after the open question, with a data name made from its label.
- R3. IF a choice question has no options THEN THE system SHALL allow saving and block publishing (F-FRM-04 R3, R7).

### F-QST-02: Edit a question   (Part 1)

- R1. WHEN the designer changes the label, help text, required flag or options THE system SHALL store them and show them at once.
- R2. WHILE a question has been published before THE system SHALL keep its data name. WHILE it has not been published, also when it was added after the form was published, THE system SHALL make its data name from the label again on each change.
- R3. WHEN two questions make the same data name, or a name is frozen for another question (also a deleted one), THE system SHALL add a number to the later one.
- R4. THE system SHALL give each option a value made from its label, unique in its question, that may start with a digit. It follows the label until the question is published, then it is frozen and never used again in that question, also after the option is deleted. Answers hold option values, conditions keep option ids.
- R5. WHILE a question has no text, or an option has none, THE editor SHALL show an empty field with the placeholder "Untitled question" or "Option 1", "Option 2" and so on, so that nothing has to be deleted before typing. WHEN the designer clears the field THE placeholder SHALL come back. The stored label stays "Untitled question" or "Option n", so the data name and the option value are made as before, and no mistake is shown while typing. Publishing refuses a question that still has no text (F-FRM-04 R6).

### F-QST-03: Copy a question   (Part 1)

- R1. WHEN the designer copies a question THE system SHALL insert a new question with new ids right after it, with the same settings and a new data name, and without its condition links from other questions.
- R2. IF the form already has 100 questions THEN THE system SHALL refuse, returning E_LIMIT.

### F-QST-04: Delete a question   (Part 1)

- R1. WHEN the designer deletes a question THE system SHALL remove it and its id from its container.
- R2. WHEN other questions depended on it THE system SHALL keep them, mark them as "needs a new condition" and say which (F-CND-06).

### F-QST-05: Order questions   (Part 1)

- R1. WHEN the designer presses up or down on a question THE system SHALL move that one id one place and change nothing else.
- R2. WHILE a question is first THE system SHALL disable its up button. WHILE last, its down button.
- R3. WHEN a move happens by keyboard THE system SHALL keep the focus on the moved question.

### F-QST-06: Undo   (Part 1)

- R1. WHEN the designer presses Undo THE system SHALL restore the form as it was before the last change, and redo SHALL reverse that.
- R2. WHILE nothing can be undone THE system SHALL disable Undo.
- R3. WHEN a change was saved already THE system SHALL save the undone state as a new change.

### F-QST-07: At most 100 questions   (Part 1)

- R1. WHEN a form has 80 or more questions THE system SHALL show "n of 100 questions".
- R2. WHEN a form has 100 questions THE system SHALL disable adding and copying and say why.
- R3. IF a request would make more than 100 questions THEN THE system SHALL refuse, returning E_LIMIT.

### F-QST-08: Saves by itself   (Part 1)

- R1. WHEN the designer changes something THE system SHALL save after 800 ms without a further change.
- R2. THE system SHALL show one of the five save states of `UIUX.md` at all times.
- R3. IF saving fails THEN THE system SHALL keep the changes, show "Not saved. Trying again." and retry.
- R4. IF the server reports E_CONFLICT THEN THE system SHALL stop saving, keep the local copy and ask the person to reload.

### F-LAY-01: Phone and wide layout   (Part 1)

- R1. WHILE the screen is under 720 px wide THE system SHALL show the questions as a list of short rows, and a tap SHALL open the question over the whole screen with a Back button.
- R2. WHILE the screen is 720 px or wider THE system SHALL show the open question beside the list.

## Conditions

### F-CND-01: Show a question by condition   (Part 1)

- R1. THE system SHALL let a question be shown always, or only when an earlier question is one of some values, none of some values, or given. "None of some values" stays hidden until the earlier question has an answer.
- R2. WHEN a condition is based on a text question THE system SHALL offer only "is given". WHEN based on a choice question THE system SHALL offer all three.
- R3. IF a condition points to a question that is not earlier in the order THEN THE system SHALL count it as a problem (F-FRM-04 R3).
- R4. WHILE the earlier question of a "none of" condition has no answer THE system SHALL keep the question hidden, in the fill page and in the answer schema.

### F-CND-02: Chains   (Part 1)

- R1. WHEN a question depends on a question that is hidden itself THE system SHALL hide it too.
- R2. WHEN the first question of a chain is answered so that it shows THE system SHALL show the next ones whose conditions then hold.

### F-CND-03: Hidden means not required, not sent, not stored   (Part 1)

- R1. WHILE a question is hidden THE system SHALL not require it.
- R2. WHEN an answer is sent THE system SHALL leave out every hidden question.
- R3. IF an answer holds a value for a hidden question THEN THE system SHALL refuse it and store nothing, returning E_HIDDEN_ANSWER.
- R4. THE system SHALL decide "hidden" only from the values of the same answer and the frozen version.

### F-CND-04: Typed values come back   (Part 1)

- R1. WHEN a hidden question is shown again THE system SHALL show what was typed in it before.
- R2. WHEN the answer is sent THE system SHALL not include values of questions that are hidden at that moment.

### F-CND-05: Editor cues   (Part 1)

- R1. WHILE a question has a condition THE system SHALL indent it under its earlier question and show a line with the words of the condition.
- R2. WHILE a chain is longer than one step THE system SHALL indent each step further, up to 3 levels, and keep the words of the line.

### F-CND-06: Moving or deleting an earlier question   (Part 1)

- R1. WHEN the designer deletes or moves a question that others depend on THE system SHALL allow it and list the affected questions.
- R2. WHILE any condition is broken THE system SHALL disable Publish and show each problem with a button that goes to the question.
- R3. WHEN the designer corrects the condition THE system SHALL enable Publish again.

### F-CND-07: One schema, one rule set   (Part 1)

- R1. WHEN a version is published THE system SHALL generate a JSON Schema (draft 2020-12) for its answers, with conditions as if/then rules.
- R2. THE system SHALL check an answer with the same core code in the browser and on the server, and both SHALL give the same result for the same answer.
- R3. IF a value has the wrong shape, for example an object where text is expected, THEN THE system SHALL refuse it, returning E_VALIDATION, and SHALL NOT fail with a server error.

## Fill

### F-FIL-01: Fill page   (Part 1)

- R1. WHEN a person opens the link of a published form THE system SHALL show its latest version as one long page.
- R2. WHEN the person sends valid answers THE system SHALL store them and show a thank-you text.

### F-FIL-02: All mistakes at once   (Part 1)

- R1. WHEN the person presses Send THE system SHALL check every visible question and show every mistake beside its question together.
- R2. WHEN there are mistakes THE system SHALL move the focus to the first one.
- R3. WHEN the person edits a question with a mistake THE system SHALL clear that mistake as soon as the value is valid.
- R4. THE system SHALL check required, email shape, text length and that the chosen options exist.
- R5. THE system SHALL show each mistake under its own field, in one small line of 5 to 12 words that says what to do, on the right under the field, and give the field a thin red edge. A required field that is empty says "Please fill in this field". There is no box that lists the mistakes. A screen reader hears the number ("Please check 3 answers before sending.") and each field is tied to its message. WHEN there are mistakes THE page SHALL scroll to the first one and focus it, so the field and its message are on the screen (T-FIL-002).
- R6. THE email rule SHALL be the rule of the HTML standard for an email field, and stricter in two points that catch typing mistakes: no dot at either end or twice in a row before the @, and a domain with an ending of two letters or more (T-INP-010). The same rule runs on the page, on the server and on the device. A form that was published before keeps the rule it was published with.

### F-FIL-03: Nothing typed is lost   (Part 1)

- R1. WHEN the person types THE system SHALL keep the values in browser storage of that form and version.
- R2. WHEN the page is reloaded THE system SHALL fill the values back.
- R3. IF sending fails because of the connection THEN THE system SHALL keep everything, say so and allow sending again with the same answer id.
- R4. WHEN sending succeeded THE system SHALL clear the kept values.

### F-FIL-04: Sending twice stores one   (Part 1)

- R1. WHEN the same answer id arrives again with equal content THE system SHALL keep one answer and return it.
- R2. IF the id arrives with different content THEN THE system SHALL refuse, returning E_CONFLICT.

### F-FIL-05: Not published and closed   (Part 1)

- R1. IF the form has no published version THEN THE system SHALL refuse the form and answers, returning E_FORM_NOT_PUBLISHED.
- R2. IF the form is closed THEN THE system SHALL refuse answers, returning E_FORM_CLOSED, and show "This form takes no more answers."
- R3. IF the form does not exist THEN THE system SHALL return E_NOT_FOUND.

### F-FIL-06: Versions   (Part 1)

- R1. WHEN an answer is sent THE system SHALL store it with the version it was made for.
- R2. WHEN a newer version was published meanwhile THE system SHALL still accept an answer for the version the person began with, while the form is open.

### F-FIL-07: Options in columns   (Part 1, changed after the first phone test)

- R1. WHEN a single choice or multiple choice question has short options THE fill page SHALL put them side by side in columns that are as wide as the longest option needs (8, 12, 18 or 30 letters), as many columns as the screen has room for, read from left to right.
- R2. WHEN the longest option has more than 30 letters THE fill page SHALL put all options one below the other. A Chinese, Japanese or Korean sign and an emoji count as two letters.
- R3. THE round or square box and the text of an option SHALL stay together, and a long word SHALL wrap inside its column and never make the page wider than the screen.

## Responses

The designer reads "responses": what a person sent, as a whole. A person who fills in a form still reads "answer", and an answer is one reply to one question (D-42). The API, the stores and the code keep the names `answers` and `answer`.

### F-ANS-01: List responses   (Part 1)

- R1. WHEN the designer opens the responses page THE system SHALL list the responses newest first, each value with the label of its question and the text of the chosen options. The page is headed "Responses" and says "No responses yet." when there are none.
- R2. WHEN the response was made for an older version THE system SHALL show the labels of that version.
- R3. WHEN there are more responses than one page THE system SHALL return a cursor.
- R4. THE editor SHALL show the button "Responses" only once the form was published, because a draft has none.

### F-ANS-02: Delete a response   (Part 1)

- R1. WHEN the designer deletes a response after confirming THE system SHALL remove that one response only. The button and the question say "response".
- R2. IF the response does not exist THEN THE system SHALL return E_NOT_FOUND.

## Storage and modes

### F-STO-01: Server mode   (Part 1)

- R1. WHEN the server starts with a database setting THE system SHALL serve the web app and the API, and keep forms and answers in PostgreSQL or MongoDB.
- R2. THE system SHALL use only `pf_forms`, `pf_versions` and `pf_answers`.

### F-STO-02: Device mode   (Part 1)

- R1. WHEN the web app is built for the device THE system SHALL run the same core rules and keep forms and answers in IndexedDB of the browser, with no server.
- R2. WHEN the same form is opened in device mode THE system SHALL show the same screens as in server mode, plus a line that says where the data stays.

### F-STO-03: One contract for every store   (Part 1)

- R1. THE system SHALL let each store implement: read by id, create if absent, replace if the revision matches, delete, list newest first with a cursor.
- R2. THE same contract tests SHALL run on memory, browser, PostgreSQL and MongoDB stores.

### F-STO-04: Format version   (Part 1)

- R1. WHEN a stored form has an older format number THE system SHALL convert it step by step on read.
- R2. IF a stored or sent form has a newer format number THEN THE system SHALL refuse it without changing it, returning E_FORMAT_TOO_NEW.

### F-STO-05: Database steps   (Part 1)

- R1. WHEN the migrate command runs THE system SHALL apply numbered steps in order and record the step reached.
- R2. IF the database is on another step than the server expects THEN THE system SHALL refuse to start with a plain message.

### F-STO-06: GitHub Pages   (Part 1)

- R1. WHEN a change is pushed to main THE workflow SHALL build the device mode with the right base path and publish it to GitHub Pages.
- R2. WHILE the workflow runs on a pull request THE system SHALL build the same bundle but not publish.

## Non-functional

| ID | Requirement |
|---|---|
| NF-SEC-01 | IF the Host or Origin header is not allowed THEN THE system SHALL refuse the request, returning E_HOST_FORBIDDEN. |
| NF-SEC-02 | THE system SHALL send the CSP and the other headers of `SECURITY.md` on every page and answer. |
| NF-SEC-03 | IF a body has the wrong shape, NUL or broken characters THEN THE system SHALL refuse it before any store is called, returning E_BAD_REQUEST or E_VALIDATION. |
| NF-SEC-04 | IF a body is over 256 KiB or a client sends more than 60 requests a minute to the answer endpoint THEN THE system SHALL refuse it, returning E_BODY_TOO_LARGE or E_RATE_LIMITED. |
| NF-SEC-05 | THE system SHALL log method, route, status and time only, and SHALL return E_INTERNAL with no detail for unexpected errors. |
| NF-SEC-06 | WHEN no network setting is given THE server SHALL listen on 127.0.0.1 only. WHEN `PF_ALLOW_NETWORK=1` is set THE server SHALL print a warning. |
| NF-A11Y-01 | Every screen SHALL work with the keyboard alone and have no axe violation in the phone and desktop sizes, in Chromium and WebKit. |
| NF-PERF-01 | WHEN a key is pressed in one field of a form with 100 questions THE system SHALL redraw only that field. |
| NF-DATA-01 | THE PostgreSQL and MongoDB stores SHALL list the same ids in the same order. |
| NF-API-01 | Every response of the server SHALL match `openapi.yaml`. |
| NF-SUP-01 | Versions SHALL be exact, the lock file committed, `npm ci` clean, `npm audit --audit-level=high` clean. |
