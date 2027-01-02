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
- A new question and a new option show an empty field with the placeholder "Untitled question" or "Option 1", so nothing has to be deleted before typing. Clearing the field brings the placeholder back. Publish refuses a question that still has no text and names it ("Question 2 has no text yet."), because its data name would be frozen for good as `untitled_question`. Publish also refuses a choice with fewer than 2 options with a text, and an option without a text, with a sentence such as "Question 2 needs at least 2 options." The server and the device refuse the same way (T-FRM-014). The editor opens the first unfinished question, marks each empty field with a red edge and a sentence under it ("Give this question a text", "Fill in this option or remove it", or "At least 2 options are needed" when the choice has only 2 options, and "Add at least 2 options." when it has fewer), repeats the refusal of the core under the question's row in the list, moves the focus to the first empty field, and clears each message when its field is filled (T-QST-013). The same marks show earlier, when a field is left (F-QST-09): a field that was left empty is marked at once with the same sentence, a field that was never left is not, and nothing turns red while the first text is typed. Which fields were left is a state of the screen. It is not stored in the form and is gone after a reload. "Back to the list" does not leave a question that has no text, a choice with fewer than 2 options with a text, an empty option or a refused limit: the question stays open, every mistake shows, and the focus goes to the first one. "Delete question" always works, and Undo brings the question back. The draft is saved with these mistakes, and Publish still checks everything (T-QST-015 to T-QST-020). A text that starts like a placeholder keeps every letter while it is typed: "Untitled question about food" and "Option 2 with rice" are not cut (T-QST-014). An option named only "Option" and a number still counts as empty and Publish refuses it (D-44).
- Fill page: one long page, opened by a link (Part 5 adds Pages and Wizards). Short options of a choice question stand side by side in columns, as many as the screen has room for. One long option (over 30 letters) puts all one below the other. All fill-page field mistakes show at once, each in one small line of 5 to 12 words on the right under its own field, with a thin red edge on the field (D-68). An empty required field says "Please fill in this field". There is no list of mistakes: a screen reader hears the number ("Please check 3 answers before sending."), and Send moves the page and the focus to the first mistake (T-FIL-002). An email address must follow the rule of the HTML standard, with no dot at either end or doubled before the @ and a domain ending of 2 or more letters (T-INP-010). A form that was published before keeps the rule it was published with. Nothing typed is lost after a mistake, a reload or a lost connection.
- Versions: publishing saves a numbered copy of the form that never changes. An old answer keeps the version it was given for, and whoever began a form with version 1 finishes it with version 1. Changes to the form reach the link only after publishing again. Part 1 has no edit history, only the published versions.
- Responses are listed newest first, with labels. One response can be deleted. The designer reads "responses" (what was sent), a person who fills in a form reads "answer" (one reply to one question), and the API and the code keep the name `answer` (D-42). The button Responses shows once the form was published.
- Two ways to run: with the server and a database, or on the device only, where forms and responses stay in the browser. The second is published on GitHub Pages after a merge to main, so that it opens on an iPhone.

Done when: every F-ID of Part 1 (list below) has a scenario and a passing test, the checks named under "Checks on every pull request" pass, and PROGRESS.md names what is done and open.

### Part 2: Full editor

The details, F-IDs and tests are in `.kiro/specs/part-2-full-editor/`.

- Sections that open and close. A section is one level deep, sits directly in the form (in a Page, after Part 5) and holds questions only. A form has at most 50 sections and still at most 100 questions in all. Open or closed is a state of the screen and is not stored in the form. A section has no data name and no answer: answers stay flat. Copy one of my forms as a start: a new draft with a new id and the title "Copy of ...", without published version, frozen names, responses, closing date and response limit.
- Drag and drop. Holding a question lights the places between the rows, and nothing else on the page moves: the rows keep their size, no section opens, and the bars "Moved" and "Choose a place" lie over the lower edge of the screen. A finger pulls the handle (44 px wide) at once or rests on it for 250 ms, a label follows it, the nearest place is marked, and the page scrolls near its edges. A drop up to 64 px above or below a place, or 30 px beside it, counts for it. The question lands with a short movement, and an Undo button appears.
- Pick up and place without dragging: tap Move, the list shrinks to short rows, every possible place lights up, tap one. It works with the keyboard too. Dragging, this and the up and down buttons use one move command. A move is never refused because of a condition: the editor says which questions now depend on a later one.
- The Add question menu is a list. Each row shows a small picture of the control, the name of the input and one help line: "Short text", "One line, such as a name"; "Message box", "Several lines of text"; "Email", "Checks that it looks like an email address"; "Single choice", "People pick one answer" (round buttons); "Multiple choice", "People pick one or more answers" (tick boxes). The whole row is one tap of 44 px or more. The picture and the help line are columns of the table of inputs in the editor, so an input of a later Part cannot be added without them.
- Limits of a question, all optional, in a section "Limits" that is closed at first. Short text and message box have a fewest and a most characters (`minLength`, `maxLength`). Without `maxLength` the most is 500 for short text and 5000 for a message box, the editor shows that number, and a setting cannot go above it. A multiple choice question has a fewest and a most choices (`minChoices`, `maxChoices`, F-TYP-03). The fill page says the limit before anything is typed ("At most 100 characters", "Choose at most 3."), counts while typing (the number on the screen changes at once, and only the text for a screen reader waits 800 ms, Part 3), and never cuts what was typed or pasted. A mistake says by how much: "Your answer is 2 characters too long", "Your answer is 3 characters too short". A fewest counts only when something was answered: an optional question may stay empty. Characters are counted by Unicode code points, so an emoji is one, in the browser and on the server, by one function of core. The limits are part of the form JSON and of each published version. A form made with Part 1 has none and opens as before, without a format step. The editor refuses limits that nobody could meet, with a sentence: a fewest above the most, a number above the cap, a fewest above the number of options, a most below 1.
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
- The format number of a form is 2 from this Part (3 in Part 3, 4 in Part 5). A form of format 1 is valid as it is, and older formats are converted on read.

Done when: every F-ID of Part 2 has a scenario and a passing test, the checks named under "Checks on every pull request" pass, and PROGRESS.md names what is done and open.

### Part 3: All other inputs without files

One Part, one branch and one pull request. It has one set of documents, in `.kiro/specs/part-3-inputs/`. The requirements are F-INP-01 to F-INP-16, F-SUG-01, F-TYP-04, F-LIM-07, F-ADD-03, F-OVW-01, F-CND-08, F-HIS-07, F-IMP-05, F-CSV-02 and F-ATK-01.

**Inputs.** There are 15 new inputs: phone (with a country), address, web address, number (with a unit such as SGD or %), yes/no, dropdown with search, star rating, "I agree" tick box, slider, range slider, date with calendar, date range with calendar, time, date and time, and ranking. With the 5 inputs of Parts 1 and 2 (short text, message box, email, single choice, multiple choice) that makes 20 inputs.

**The counter, carried over from Part 2.** The character counter on the fill page changes at once while typing. Only what a screen reader hears waits for a pause of 800 ms, so the visible number and the spoken one are two elements: the visible one is not a live region, and the spoken one is a polite live region that is hidden from the eye. T-LIM-003 and its rule in Part 2 say this. A question without a limit of its own keeps showing no hint.

**Limits, as in Part 2** (said on the fill page before typing, refused in the editor when nobody could meet them, dropped with a notice on a type change).

- Number: the smallest, the largest and the number of decimals.
- Star rating: from 3 to 10 stars.
- Phone and web address: a fixed most, shown in the editor. A phone also has a start country (F-INP-15).
- Address: a fixed most for each part, shown in the editor, and a start country, as the phone has (F-INP-16, D-52).
- Slider and range slider: the smallest, the largest and the step.
- Date, date range, and date and time: the earliest and the latest.
- Time: the earliest and the latest.
- "I agree" is never ticked in advance.
- Slider and range slider also have a number box and start empty, so "not answered" never looks like an answer. Each is one line (a track) with one thumb, or two for the range slider. The number stands in a box above its thumb and travels with it. A tap on the box opens it for typing. From 10,000 on it is short (10K, 1.5M) until it is opened, but a number like 12,345 stays whole until it is long, and 1,234,567 shows as 1.23M (T-SLD-003). The two boxes of a range slider are named "From" and "To" and never cover each other (T-RSL-003). The thumbs keep the names "Lower value slider" and "Upper value slider". Before an answer a dash stands in the box and the thumb is hollow, and a line under the track says how to answer: "Tap the circle for 0", or "Tap a circle for 0 to 100" for a range. One tap on the thumb or the Space key gives that answer (T-SLD-004, T-RSL-004). A screen reader hears "Not answered". Both ends of the scale stand under the line for everybody (T-SLD-005), and the step is for a screen reader only, an x with a name clears the answer, and dots show the steps when there are 12 or fewer. The track takes a press and a drag of a mouse or a finger and moves in the steps of the designer (T-SLD-002, T-RSL-002).
- The settings of a slider, a range slider, a number, a rating, a phone and an address start open when the question is opened, because the input has no meaning without them (F-LIM-01). The section "Limits" of the other inputs is closed at first, as in Part 2.
- The line for a mistake under a field of the editor always keeps its height, so nothing under it moves when the mistake comes or goes (T-QST-023, D-53).
- Dates can always be typed beside the calendar.
- Ranking works by dragging and with buttons.

**Checks.** The rules are the same in the browser, on the server and in the JSON Schema. The message is in red under the field.

- Phone (F-INP-01, F-INP-15): a country field and a number field. The number has a length that is possible for the country, checked with the package libphonenumber-js (D-51). It is stored as one text in international form, a + and 7 to 15 digits (E.164), for example `+6561234567`. Spaces, hyphens, dots and brackets may be typed and are not stored. Nothing is reformatted while typing. Whether the number is in use is never checked.
- Address (F-INP-16): an object of fixed parts, built around the country in the answer (D-52). Every address shows a searchable Country field first, the same field as the phone, that starts with the Start country of the question or Singapore. Singapore: `lines` (block or house number and street, required), `unit` (optional), `building` (optional) and `postalCode` (6 digits, spaces ignored, required). Any other country: `lines` (one box of up to 5 lines, required) and `postalCode` (optional). The answer always holds `country`. When the person changes the country, what was typed in `lines` and `postalCode` stays. `unit` and `building` come back when Singapore is chosen again, and they are not sent and not stored for another country. Only the start country with nothing else typed is not answered (it is no answer, so a required question is refused and a question that is not required stays empty). When the question is not required and something more than the start country is typed, every part that is needed must be complete. Each error stands under its own field. A question of the type address has the optional field `country` (the Start country, as for the phone). The old field `addressKind` is still accepted when a form is opened, does nothing, and is not written again: not by the editor, not in the JSON file, not in the history and not by the generator. The format number stays 3. An address is never looked up and never called verified.
- Web address: only http and https, with a domain. Never `javascript:`, `data:` or `file:`. It is shown as text and never as a link.
- Number: a plain decimal, no letters, no "1e5". A comma or a dot, as typed in the language of the browser, is understood. A doubtful one such as 1,234 is asked about.
- Yes/no, dropdown and rating: only a value that exists.
- "I agree", when required, must be ticked.
- Dropdown and ranking need at least two options with a text, like the choices.
- Date: a real calendar day, also 29 February, stored as YYYY-MM-DD.
- Time: 00:00 to 23:59.
- Date and time: with its time zone.
- Date range: the end is not before the start.
- Slider and range slider: inside the limits and on a step, and "From" is not above "To".
- Ranking: every option exactly once.

**Text and attacks.** For every new input text stays text. The new inputs are added to the attack tests T-SEC-010 and T-SEC-011, and for an address each part gets an object, a list and a very long text. Phone numbers and addresses are personal data (SECURITY.md). What people write is stored unchanged.

**The editor.** It suggests a control and the designer decides: two options suggest single choice or yes/no, few options single choice, many options dropdown.

**Type changes** (D-24, rows added to the table of Part 2). Dropdown, single choice and yes/no change into each other, and yes/no needs exactly two options. Email and phone can become short text, and an address can become a message box. The notice says that the parts become one text. Number, slider and rating change into each other. Date can become date and time. A change that loses a setting says so first and waits for a confirmation, as in Part 2.

**Everywhere else.** The new inputs join the conditions, the words of the history, the JSON file, the CSV file and the Add question list, each with a picture and a help line. A condition on an address can only ask whether it is given. The CSV file has one column for each part of an address, for example `home_address.postalCode` (the data name has no dot). The overview of the responses counts phone and address answers and never lists a number or an address.

**Phone and address on the fill page.** The country field works like the dropdown with search and finds a country by its name, its short name (ISO) or its calling code, for example "Singapore (+65)". It shows no flags. A number that starts with + or is pasted with its country code sets the country field, and a code that several countries share, such as +1, keeps the chosen country when the number fits it. A phone is one row: the calling code, then the number (T-LOK-001). The open country search takes the whole row, and a chosen country shows its code again. An address keeps its parts one under the other. Autocomplete and the keyboard follow the HTML standard (see UIUX.md).

**One look for all inputs (D-68).** A fill-page field mistake has 5 to 12 words, says what to do, has no full stop, and stands in one small line on the right under its field. The field has a thin red edge. An option of a choice is a card that is pressed as a whole. The chosen one is blue with a thicker edge and a filled mark, and a group has no frame. Editor messages keep their full stop: the Publish refusals in `publish.ts` ("Add at least 2 options.", "Question N needs at least 2 options."), the answer-shape messages and the editor command messages. The calendar button stands inside the date field. The calendar lies over the page and closes on a press outside it. Start and end of a date range stand side by side where both fit, and one under the other at 320 px. A dropdown has an arrow inside its box, and a ranking has quiet rows with arrows and no boxes. Corners are 6 px for small marks, 10 px for fields, cards and buttons, and 14 px for what lies over the page. They are the variables `--corner-s`, `--corner` and `--corner-l` in `packages/web/src/styles.css` (D-68, T-LOK-001 to T-LOK-003).

**Overview.** An overview of the answers per question.

Done when: every F-ID of Part 3 has a scenario and a passing test, the checks named under "Checks on every pull request" pass, and PROGRESS.md names what is done and open.

### Part 4: Scan a paper form

- Scanning is optional. A new form starts empty, from a scan, or as a copy.
- The user takes a photo or picks a picture or PDF. Everything runs on the device and nothing is uploaded. No LLM and no model that finds fields. The picture is straightened, the text is read, shapes are found, and own rules choose the input: a small circle is single choice, a small square is multiple choice, a line, a box, a table cell or letter boxes is short text, a tall box is a message box. The label is the nearest text on the left or above. Words are wiped before lines are found, and circles and squares before labels are read.
- Before reading, the page says when the picture is blurred, dark or cut off, and straightens it. File size, picture size and the number of PDF pages are limited before anything is opened.
- A review page follows, because errors are expected. The scan with numbered boxes stands beside the questions, and on a phone above the current question. Uncertain ones are marked "Please check" and come first. The user corrects the text beside the enlarged part of the scan, changes the type with one tap, taps the scan to add a missed field, and can remove, merge or split. Text that fits nowhere is listed as "Not used". When nothing was found: try again or start empty.
- Own rules also choose the input from the label: a label such as "Mobile" or "Phone" suggests the phone input, and "Address" suggests the address input.
- The result opens in the editor as a normal form, as Sections on one long page (Part 5 adds Pages and Stages). Publishing waits until every mark is checked. The scan is deleted afterwards.
- Packages, exact versions, served by the app itself, with checksums compared in CI: tesseract.js 7.0.0 and @tesseract.js-data/eng (own workerPath, corePath and langPath) and pdfjs-dist from npm. OpenCV.js 5.1.0 comes only from `opencv-5.1.0-docs.zip` in the releases of github.com/opencv/opencv, never from npm. SHA-256 of the zip: `62ad86c8154efc3974bcca0afc92503f6402e23ffa30bf3d478253d914a2c49f`. SHA-256 of `js/bin/opencv.js`: `efa9e76529df8bf21fd8256be99ee11add2c4ca60a76d76585d58c9cb8ea1f64`. The npm packages `opencv.js` and `node-tesseract-ocr` are never used.
- OpenCV.js needs `unsafe-eval`, so it runs in an iframe with `sandbox="allow-scripts"` and its own rule: `default-src 'none'; connect-src data:; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'`. Pixels go in and shapes come out by postMessage, and the form of each message is checked. A test proves that the frame cannot reach the network, storage or the page. The app itself gets only `'wasm-unsafe-eval'`. Every `cv.Mat` is freed.
- The first task, a small test page on a real iPhone, is done: nine runs on an iPhone 16 Pro Max without a crash. So scanning is on for phones (D-74). When the browser closes the page for lack of memory, the page says so at the next visit and suggests a computer or an empty form.
- Python draws the test forms and is run by hand. The rules are measured by the browser tests in CI, with the same program that people use (D-75).
- Test forms of our own, each as PDF and as an image, a good photo and a poor photo: one page without sections, one page with sections and letter boxes, a long one of four pages with tables, and one with three stages. They are saved in the repository with the list of fields each should give. No forms of other organisations. The accuracy is measured on them, and the real numbers are published, poor ones too.

Form guidance (forms.md 3.1.0, "Paper to screen", ours and not measured yet; numbers replace this line when the test forms give some):

- F-SCN-01: WHEN the scan review shows a question THE page SHALL show what the paper left unsaid: one answer or several (from the shape), required or not, and the format (the input). It also shows a line such as "3 of 12 questions are required". A question is required only when the paper says so with a star or the word "required" or "mandatory" near its label (own rule, marked "Please check"). Otherwise it is not required (D-61).
- F-SCN-02: Text that says "for office use", "official use" or "internal use" (own list of words) and the boxes under it SHALL NOT become questions for the person who fills in. They are listed under "Not used" with the reason "For office use: another person fills this on paper" (D-60).
- F-SCN-03: WHEN a table is found THE review SHALL say "This table became 6 questions. Each cell is its own question." and the table heading becomes a Section title (D-59).
- F-SCN-04: WHEN two neighbouring fields are labelled like a given name and a family name THE review SHALL suggest "Merge into one question: Name" as a "Please check" hint, because forms.md says one field for the whole name unless the parts are really needed. The designer decides, with the existing merge action.
- F-SCN-05: Before publishing, the review page asks "Which question can go?". Every scanned question has Remove, and the page says that a question that is not needed is better removed than copied.
- F-SCN-06: The scan check page. It showed that an iPhone 16 Pro Max can scan, and it is removed.
- F-SCN-07: Open photos or a PDF, with limits, a warning for a poor picture, and nothing sent.
- F-SCN-08: Recognise the questions by own rules on shapes and words.
- F-SCN-09: Review every question beside the paper and open the result in the editor.
- F-SUG-02 (D-62, extends F-SUG-01, a suggestion only, the designer decides): WHEN a label such as "Name", "Email", "Phone", "Address" or "Birthday" suggests a purpose about the person THE editor offers "Let the browser fill this in" for short text, with one of the purposes of WCAG 2.2 1.3.5 (the HTML autocomplete tokens). It is stored as an optional setting of the question in format 3 (additive, as D-22 and D-49). Phone and address keep the tokens they have (D-62).

Done when: every F-ID of Part 4 has a scenario and a passing test, the checks named under "Checks on every pull request" pass, the review questions of the forms guidance were asked, and PROGRESS.md names what is done and open.

### Part 5: Long forms and wizards

Words, used the same way in every document:

- **Section**: a group of questions with a title, one level deep. Built in Part 2.
- **Page**: one screen of a form, with Next and Back. It holds Sections and questions.
- **Stage**: one or more Pages that are completed together, such as "Your details". It has a title, and it is saved when it is completed.
- **Wizard**: a form shown Page by Page. A multistage form is a Wizard with Stages. Stages are optional: a Wizard may have only Pages. When a Wizard has Stages, every Page is in one.

Layout (the designer chooses it under "Layout", and it can be changed at any time):

- F-LYT-01: The designer chooses "One long page" or "Wizard: one Page at a time". Changing it loses no question, condition or data name. In a Wizard only the open Page is drawn.
- F-LYT-02: One long page has two ways to load. "Load all" is the default and draws every question at once, as before. "Load as you scroll" draws the first questions and the next ones before the person reaches the end.
- F-LYT-03: From 30 questions on, the editor suggests, in this order: remove a question that nobody needs, split the form into Sections or a Wizard, and only last "Load as you scroll", which helps the phone and not the person (forms.md). It never changes the layout by itself. The number 30 is ours (D-54).

Load as you scroll:

- F-LOD-01: The form is still fetched once, as one JSON. Only the drawing on the screen waits.
- F-LOD-02: It draws whole Sections, or 10 questions at a time where there are no Sections. What is drawn stays drawn.
- F-LOD-03: Checks, conditions, required questions and Send use the whole form, never only the drawn part. A mistake in a part that is not drawn yet draws it and goes there.
- F-LOD-04: It works with the keyboard and a screen reader. The page says how many questions there are. A button "Show all questions" draws the rest, also for searching in the page. Printing draws all.
- F-LOD-05: Typed answers stay after a reload, as now.

Wizard:

- F-WIZ-01: Next checks the open Page and shows its mistakes under the fields. Back never checks and never loses anything.
- F-WIZ-02: Progress is shown in words, such as "Step 2 of 4", with the title. Steps hidden by a condition are not counted. The step and the title are also in the title of the browser page.
- F-WIZ-03: After Next and Back the focus goes to the title of the Page.
- F-WIZ-04: Everything is sent once, at the end, as one response. The server checks the whole form again and trusts no step.
- F-WIZ-05: Choosing an answer never moves to the next Page or sends the form by itself (WCAG 2.2 3.2.2). Only Next and Send do.
- F-STG-01: A completed Stage is saved on this device. It can be opened again and changed until the form is sent. After a reload the person continues at the same Page. The page says where the answers are kept (in this browser, on this device) and until when (until the form is sent, or until the browser data is cleared).
- F-CND-09: Conditions work for Sections, Pages and Stages too, and only on earlier questions. What is hidden is not required, not sent and not stored.

Mistakes on long pages and Wizards:

- F-MSG-01: WHEN Send or Next finds mistakes THE page SHALL show, above the button, a visible line such as "3 answers need checking" with a button "Go to the first one" that moves the focus to it. A hidden part is drawn first (F-LOD-03). The line is also read by a screen reader. The sentence for screen readers that exists today stays.
- F-MSG-02: A shown mistake goes away as soon as its answer is right. Nothing that was typed is lost.

Editor:

- F-EDT-01: The designer can add, rename, move, copy and delete Pages and Stages, and move questions between them with the same move command as in Part 2.
- F-EDT-02: Splitting a long Page suggests one Page per Section.
- F-EDT-03: Going back to one long page keeps the Sections. Questions of a Page that are in no Section become a Section with the title of that Page, because Sections are one level deep. If that would make more than 50 Sections, the change waits and says so.
- F-EDT-04: Preview shows the chosen layout.

Data and limits:

- F-FMT-01: Pages and Stages are containers in the same map of items. The form format gets a new number, 4. Older forms are converted to "One long page, load all".
- F-FMT-02: The layout is frozen with the published version.
- F-FMT-03: Responses, CSV and data names stay flat.
- F-FMT-04: Limits: 100 questions (as now), 50 Sections (as now), 20 Pages and 10 Stages. More gives E_LIMIT, and a JSON file over a limit is refused.

Also in this Part, unchanged from the earlier plan:

- F-DCL-01: A declaration page: the text, "I agree", and full name and date if wanted. Its wording is frozen with the published version. A scan that holds words like "I declare" suggests this page.
- F-RVW-01: A Page to check all answers before sending. Every answer has "Change", and after the change the person comes back to this Page. Whether a completed Stage also shows its answers in a very long form is decided when the requirements file of Part 5 is written.
- F-INF-01: Information text and a closing page. An earlier answer can be shown inside a later text. The closing Page says that it worked and what happens next, in the designer's words, with the default "Your answer was sent." The help line of an information text says: give the time it takes only if somebody measured it, and say what to have at hand (D-64 for the reference).

Tests:

- F-TST-01: Every layout gives the same response for the same answers.
- F-TST-02: 100 questions in all layouts. The time until the first question can be used is measured on a slow phone, with the longest allowed form, and written down.
- F-TST-03: The attack tests and axe run on every layout.
- F-TST-04: A test with a real click shows that a mistake appearing does not move a button between press and release (as D-53 for the editor).

Not built now. The screens keep their present names and buttons until this Part is built.

**Building a form**

**Add an input at a place**
- F-PAL-01: On a wide screen the inputs stand in a panel beside the form, each with its picture and name. An input is dragged to a place between two questions, into a Section, a Page or a Stage, and dropped there. The places light up as when a question is moved, and it is the same move command and one step of Undo.
- F-PAL-02: On every screen there is a + between two questions, and at the start and the end. It opens the Add question list, and the new question lands exactly there. This is the way on a phone and with the keyboard. Nobody has to drag.
- F-PAL-03: When a question is open on a wide screen, the panel of inputs makes room for it. The form itself never becomes narrower than it is today.
- F-PAL-04: "Add question" stays and adds at the end. The limit of 100 questions counts for every way.

**Toolbar with icons**
- F-TLB-01: The actions of a form stand in one toolbar of one line that stays at the top while the page scrolls, also at 320 px.
- F-TLB-02: Icon alone only where nearly everybody knows it: Undo, Redo, Preview, Copy, Delete, Move up, Move down, More. Publish stays a word. Everything else has an icon and a word.
- F-TLB-03: Behind More, each with icon and word: Close automatically, Close form now, Export form, History, and Delete form last and apart from the others. Responses stays visible once the form was published.
  New names: "Closing and limit" becomes "Close automatically" everywhere (button, heading, documents, tests), with one line under the heading: "The form stops taking responses at a date, after a number of responses, or whichever comes first." "Close form" becomes "Close form now". The fields and the rules stay.
  "Save as file" becomes "Export form", and "Open a file" in the list of forms becomes "Import form". The button for responses stays "Export CSV".
- F-TLB-04: An icon alone has a name for a screen reader, and the name shows on hover and on keyboard focus. Each target is at least 44 px. Delete asks or can be undone, as today.
- F-TLB-05: The save state ("All changes saved") stays as words.
- The icons and where they come from are chosen when this Part is built, after reading ui-ux.md of the framework (outside this repository) and https://uxdesign.cc/7-principles-of-icon-design-e7187539e4a2. The choice goes into UIUX.md and the reason into DECISIONS.md. Fixed are only: a free licence that is recorded, the files served by the app itself, and no inline styles.
- Tests: drop into each kind of place, + at each place, Undo, keyboard only, 320 px, axe, and that every icon alone has a name.

**Address**
- F-ADR-01: The country field of an address shows the country without the calling code ("Singapore", not "Singapore (+65)"). The phone keeps the code.

**Half stars**
- F-RAT-01: A star rating has a switch "Allow half stars" in the editor, beside "Number of stars". It is off at first, and a form without the setting keeps whole stars.
- F-RAT-02: With the switch on, a tap on a star gives that whole star. A tap on the same star again gives half a star less, and one more tap gives the whole star back. So each target stays 44 px. A line under the question says: "Tap the same star again for half a star". The smallest answer is 0.5.
- F-RAT-03: The arrow keys move by half a star. A half star is drawn as half a shape and not only by colour, and a screen reader hears "3.5 of 5 stars".
- F-RAT-04: The answer is stored as text, such as "3.5". The server takes halves only when the published version allows them. The CSV and the overview show the halves.
- F-RAT-05: The setting belongs to form format 4. Turning it off changes only versions published later, and given answers stay as they are.
- Tests: the switch on and off, a tap, a second and a third tap, the keyboard, 320 px, axe, a half star refused by the server when it is not allowed, CSV, overview, and a form of format 3 opened after the change.

Done when: every F-ID of Part 5 has a scenario and a passing test, the checks named under "Checks on every pull request" pass, and PROGRESS.md names what is done and open.

### Part 6: Files

- File or photo upload, picture choice, drawn signature. That makes 23 inputs.
- Files are kept apart from the answers, in a folder or S3-compatible storage. The answer holds only the id. The real type, size and number are checked. Names are random, and a file is never run or shown as a page.
- A drawn signature and a signature on paper are not the same in law, and the rules differ by place. The Add question help line says "A picture of a signature", and the editor notice tells the designer to ask about the law of their place. The form never says that it is a legal signature (forms.md).

### Part 7: More databases and embedding

- At least MySQL and DynamoDB, with the same tests as the others.
- Use of a form inside another website.
- A signed notice to another system when an answer arrives.

### UI and UX (a step after Part 7, not a numbered Part)

One step with its own pull request, before Part 8, so that Part 8 checks it too. Its details are written in `UIUX.md` when it is built.

- Navigation: the same simple bar on the owner's screens, with Forms and Dashboard, and the open one is marked. The editor links to the Dashboard filtered to that form. Leaving the editor never loses a change. It fits on a phone. The fill page never shows this bar.
- Dashboard: the responses of all forms on one page, newest first, with form, time and the first answers. Filter by form. The number of responses per form. A row opens the response. "Show more" as in the other lists. It has the states empty, loading and error. It works with the server and on the device only.
- It needs one new address in `openapi.yaml` that lists the answers of all forms with a cursor, for every database.
- There is no login, so it follows the rule of the Responses page: only for the owner on this computer. SECURITY.md says that it needs a login before the server is opened to a network.
- The Responses page of a form stays. Other improvements of the screens are listed here when the owner decides them.

Candidates from forms.md of framework 3.1.0, decided by the owner when this step is written, none of them promised:

- A date that people know, such as a birthday, typed as day, month and year, with the calendar as a help. The date of Part 3 is a box `YYYY-MM-DD` with a calendar button (D-48).
- A notice in the editor that a slider is hard to set and a number box is better for an exact value.
- An editor hint to offer "I do not know" or "Does not apply" where that can be true.
- The same visible count of mistakes and way to the first one on the one-page fill page.
- A check of each warning about weak questions from forms.md ("Tools that build forms"). Publishing already refuses a question with no text, a choice with fewer than two options and several broken conditions (`packages/core/src/publish.ts`, `packages/core/src/conditions.ts`). Only these are still open: options with the same text, and a condition that can never be true for a reason those checks do not see.

Written down now. Nothing of it is built in Part 4.

New look (framework 3.2.0, decided by the owner on 2 January 2027):

- The look gets its own theme. The accent of today is 7 degrees of hue away from that of Parking Log, and at least 30 are wanted. First the card "Look" in UIUX.md is filled in, then three drafts are drawn on the same real form, light and dark, and the owner chooses one.
- All colours become named values by role, for light and for dark, in one file that `check-theme.mjs` checks in CI. Keys, states and the places of things stay.
- F-LKS-01: The line under a slider, such as "Tap the circle for 0", SHALL never be cut off. It wraps or stands on a line of its own. It is cut off today at 200 percent text, also for 0 to 100 at 390 px, and at 320 px for a range such as 1234 to 123456. Nothing under the slider SHALL move when it is answered. A failing browser test for these three cases comes first.
- F-LKS-02: The slider gets a style of its own: a flat number box with a thin border like the other inputs, no shadow, and no white ring on the thumb. The dash, the hollow circle, both end numbers and typing in the box stay.

### Part 8: Security hardening

No new feature.

- OWASP ASVS 5.0, level 2, for the chapters that fit. SECURITY.md has one line per requirement: met with proof, not applicable with reason, or not met with risk. Never "compliant". Login, sessions and accounts do not apply.
- Every control in the threat table names an existing test. Each control is broken once to see its test fail.
- Trusted Types in both page policies. The sandbox frame of Part 4 keeps its own rule.
- All projects under jewkoh.github.io share one origin and could read each other's browser storage, and GitHub Pages cannot stop framing. Both are named in the threat table and the limits. The on-device list of forms says: for trying out, do not collect real personal data here.
- Server: time limits for slow requests, a limit on connections, and rate limits on the other writing addresses that normal work never reaches, each with a test. Database: smallest rights for the running server, a second user for migrations, and the database tests run that way. When opened to a network, RUNNING.md and the server say that HTTPS and a login in front are needed.
- Review again: scan, file upload, embedding, signed notices (signature, replay, no calls into the own network) and new databases.
- A personal data table: what, why, where, how long, who, how deleted. Deleting a form deletes its answers and history, with a test. A licence list of all packages in DECISIONS.md. How to report a weakness, and what to do in an incident.
- API proof with Postman: a collection in `postman/portable-forms.postman_collection.json` that anyone can import. In order: create a form with every input, publish it, read it as public, send an answer, send it again and get the same one, refuse wrong answers with their codes, list, delete the answer, delete the form. Each request has checks, and the address is a variable. Only invented data, no secrets. It agrees with `openapi.yaml`, and the API tests that exist stay. CI runs it against PostgreSQL and MongoDB with the official Postman CLI if that works without an account or key. If not, it is run by hand and the result is written down. The npm package `newman` is never added: on 2 January 2027 `npm audit` found 1 critical and 12 high weaknesses in it.
- At the end: attack tests over every input and screen, one security review of the whole code, and the finished rows of LIFECYCLE.md closed with proof.

### Last step: README

After Part 8. A full README.md of at most 120 lines, with real screenshots, and only what exists and was checked. The About text and topics of the repository are suggested in the report, and the owner sets them.

## Form guidance: forms.md of framework 3.1.0 applies from Part 4

Note: this guidance applies from Part 4. Parts 1 to 3 are not changed.

`forms.md` of the framework (outside this repository) is used for the screens people fill in and for the designer from Part 4 on. Parts 1 to 3 stay as built. It gives each rule a label: measured (a study with numbers), advised (large teams after tests) or ours (a choice of the framework). This file quotes the label where it quotes a rule.

- Before a question is added to any new screen, its five asks are answered: what is decided with it, who has to answer it, whether it is known already, how a wrong answer is noticed, and how long it is kept and who sees it. A question with no answer to the first ask is removed.
- Each review of a Part from Part 4 on asks the six review questions. Correctness: does every path through the conditions work, also back and after a reload. Readability: can five people who think aloud answer each question without asking back (marked "not run" when it was not done). Architecture: does the same form work as one page and as a Wizard. Security: is each question needed, and does the server check everything again. Performance: how long until the first field can be used on a slow phone with the longest form. All: which question can go.
- The decisions D-57 to D-66 in DECISIONS.md.
- Differences from forms.md that were chosen on purpose are in D-58, D-59, D-60, D-64, D-65 and D-66.

## Checks on every pull request

One workflow, on pull requests and on main, with four checking jobs: `test` (types, lint, build, unit tests, `npm audit`, the two scripts in `scripts/`, the licence check), `db-tests` (all tests with PostgreSQL and MongoDB), `e2e` (one job that runs end-to-end tests with axe in all four projects: Chromium and WebKit at phone and desktop size) and `secret-scan` (gitleaks). A fifth job, `pages`, publishes the on-device version from main only. Nothing more, except what a Part adds in its own words: the checksum check of Part 4 and the Postman run of Part 8. Lifecycle rows that are left out stay "open" with the reason.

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

## Requirement IDs of Part 4

The text of each requirement is above or in `.kiro/specs/part-4-scan/requirements.md`. Numbers are never reused.

| Area | F-IDs | Topic |
|---|---|---|
| SCN | F-SCN-01 to F-SCN-09 | Scan: required or not and the count, office use left out, a table as questions, one name field, which question can go, the scan check page (removed), open a file, recognise, review |
| SUG | F-SUG-02 | The editor offers "Let the browser fill this in" from the label |

## Requirement IDs of Part 5

The text of each requirement is in `.kiro/specs/part-5-wizards/requirements.md`, written when Part 5 is built. The rules are in the Part 5 section above.

| Area | F-IDs | Topic |
|---|---|---|
| LYT | F-LYT-01 to F-LYT-03 | Choose a layout, load all or load as you scroll, the suggestion from 30 questions |
| LOD | F-LOD-01 to F-LOD-05 | Load as you scroll: one fetch, what is drawn, whole-form checks, keyboard and print, kept answers |
| WIZ | F-WIZ-01 to F-WIZ-05 | Next and Back, progress in words, focus, one send, no send by choosing |
| MSG | F-MSG-01, F-MSG-02 | Count of mistakes with a way to the first, a mistake leaves when right |
| STG | F-STG-01 | A completed Stage is saved and can be changed |
| CND | F-CND-09 | Conditions for Sections, Pages and Stages |
| EDT | F-EDT-01 to F-EDT-04 | Pages and Stages in the editor, split, back to one long page, preview |
| FMT | F-FMT-01 to F-FMT-04 | Containers in the item map, frozen layout, flat data, limits |
| DCL, RVW, INF | F-DCL-01, F-RVW-01, F-INF-01 | Declaration Page, Page to check answers, information text and closing Page |
| TST | F-TST-01 to F-TST-04 | Same response in every layout, 100 questions measured, attack tests and axe, no moving button |
| PAL | F-PAL-01 to F-PAL-04 | Inputs in a panel to drag, + at every place, room for the open question, Add question at the end |
| TLB | F-TLB-01 to F-TLB-05 | One toolbar of one line, icons and words, More, names and targets, save state in words |
| ADR | F-ADR-01 | The country of an address without the calling code |
| RAT | F-RAT-01 to F-RAT-05 | Half stars: the switch, taps, keys and drawing, storage and server, format 4 |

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
| E_LIMIT | 422 | A count limit is reached, such as 100 questions, 50 sections, 20 pages, 10 stages, or the response limit of a form. |
| E_FORMAT_TOO_NEW | 422 | The stored or sent form has a newer format than this program knows. |
| E_HOST_FORBIDDEN | 403 | The Host or Origin header is not allowed. |
| E_BODY_TOO_LARGE | 413 | The request body is over the size limit. |
| E_UNSUPPORTED_MEDIA | 415 | The content type is not JSON. |
| E_RATE_LIMITED | 429 | Too many requests from this client. |
| E_INTERNAL | 500 | Anything unexpected. The body says nothing more. |

The order of checks on a request: host and origin, size, content type, rate, JSON shape and characters, existence, revision, a stored answer with the same id and content (returned as it is, also after the form closed or is full), state (closed by the designer, closing date passed, published), the response limit (E_LIMIT), rules. A second count after the write removes an answer that took a place over the limit.

## Known limitations of Part 4

- The scan was measured on our own clean test forms only. Handwriting, other languages than English, paper with colours and forms in several columns are not measured. A poor photo gives almost nothing that is right, and the page warns before it reads one.
- Only an iPhone 16 Pro Max was tried. An older phone may have too little memory.
- Questions that depend on another ("If yes, please say") become normal questions. The condition is added in the editor.
- A signature is listed as not used until Part 6 adds the input.


- No login. The server answers this computer only, unless opened on purpose (D-14). Anyone who can reach it can use it, and the history does not say who changed a form.
- Device mode keeps data in one browser. Clearing site data deletes it. A form can be saved as a JSON file and opened again. Answers can be saved as a CSV file. A file does not hold answers.
- 20 inputs exist. Part 6 adds the last three.
- No queue of answers while offline: a lost connection keeps the typed answer and Send is pressed again.
- The history keeps all published versions and the last 50 other entries. Older edits are gone.
- The response limit is checked by count after the write, so under very many simultaneous answers the last places are decided by the order of the count, and one answer may be refused although it arrived first.
- The QR code is checked by a test against its source text only. Reading it with a phone camera is a manual check (not run here).
- The drag needs pointer events. Pick up and place and the up and down buttons do the same without them.
- A finger drag is tested with real touch events in Chromium only. Playwright cannot send a moving touch in WebKit, so the iPhone browser is a manual check (not run here).
- Sliding with a finger on the slider and the range slider is tested in Chromium only (T-SLD-002). WebKit cannot get a moving touch from Playwright, so the iPhone browser is a check by the owner on an iPhone (not run here). The number boxes and the keyboard set the same values.
