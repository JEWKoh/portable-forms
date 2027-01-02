# UIUX.md

Journeys, states, layout and texts of Parts 1 to 4. Requirements are in `.kiro/specs/part-1-start-to-end/requirements.md`, `.kiro/specs/part-2-full-editor/requirements.md`, `.kiro/specs/part-3-inputs/requirements.md` and `.kiro/specs/part-4-scan/requirements.md`. Screens of later steps (the Wizard of Part 5, the Dashboard of the UI and UX step) are described in `SPEC.md` and get their rows here when they are built. The product is called Portable Forms. No screen shows the word "demo" or the words "Form Builder".

From Part 4 on the screens follow the section 'Form guidance from Part 4' below and forms.md of framework 3.1.0 (D-57). Parts 1 to 3 keep the texts above.

## Screens

| Screen | Hash route | Who |
|---|---|---|
| Forms list | `#/` | Designer |
| Editor | `#/forms/<id>` | Designer |
| Answers | `#/forms/<id>/answers` | Designer |
| Fill page | `#/f/<id>` | Respondent |
| History | `#/forms/<id>/history` and `#/forms/<id>/history/<entry>` | Designer |
| Import preview | `#/import` | Designer |
| New form from a scan, and its review | `scan.html`, a page of its own (D-74) | Designer |

## Journeys

Each journey has one end-to-end test (L-TST-02).

| ID | Goal | Steps | What can go wrong |
|---|---|---|---|
| J-1 | Create a form | Forms list, "New form", type a title, the editor opens | Empty title: the field says "Give the form a title." |
| J-2 | Add questions | "Add question", pick one of five inputs, type the label, add options for the two choice types | More than 100 questions: the add button is off and says why |
| J-3 | Make a question depend on an earlier one | Open a question, "Show this question", pick "only when an earlier answer...", pick the question and the rule | The earlier question is deleted later: the editor names the affected questions and publishing waits |
| J-4 | Publish and share | "Publish", the link appears with a "Copy link" button | Problems found: each is listed with a button that goes to the question |
| J-5 | Fill a form | Open the link, answer, "Send" | Mistakes: all show at once beside their questions. Lost connection: the input stays and "Send" can be tried again |
| J-6 | Read responses | Editor, "Responses" (shown once the form was published), newest first, with question labels | No responses yet: an empty state |
| J-7 | Delete a response | On a response, "Delete", confirm | Confirm is the only step that cannot be undone, and it says so |
| J-8 | Run on the device | Open the Pages address. Same screens. The forms list says where data is kept | Site data cleared: the list is empty again. The Known limitations say so |
| J-9 | Close a form | Editor, "Close". The link now says the form takes no more answers | none |
| J-10 | Delete a form | Forms list or editor, "Delete", confirm. The form, its versions, its responses and its history go | Same as J-7 |
| J-11 | Organise the questions | Add a section, give it a title. Move a question: tap "Move", the possible places light up, tap one (or drag the question, or use Up and Down). "Moved" and "Undo" appear. Open "Preview" to see the form as a respondent does | Escape or "Cancel" leaves pick-up mode. A drop outside a lit place changes nothing. A condition that now points forward is named |
| J-12 | Change the type of a question | Open a question, "Change type", pick a type from the short list. A notice says what is lost and asks "Change type" or "Cancel" | A type that does not fit is not offered. Cancel changes nothing |
| J-13 | Start from a copy | Forms list, "Copy" on a row. A new draft "Copy of ..." opens | The old form is of a newer format: "This form was made by a newer version of Portable Forms." |
| J-14 | Go back to an earlier state | Editor, "History". Open an entry to see the form as it was, "Compare" to see the differences, "Restore", read the sentence, confirm | No entries yet: "No changes are kept yet." The form changed elsewhere: "This form changed elsewhere. Reload to see it." |
| J-15 | Take a form to another place | Editor, "Save as file". On another device or browser: forms list, "Open file", read the preview, "Use this form" | A wrong file: each problem as a place and a reason, nothing stored. A newer file: "This file was made by a newer version of Portable Forms." |
| J-16 | Close a form by date or count, and share it | Editor, "Closing and limit": set a date and time, set a number of responses. Publish. The link has a QR code beside it | The date is in the past: the form takes no answers at once and the editor says so. A full form: the fill page says "This form has all the answers it takes." |
| J-17 | Take the responses into a spreadsheet | Responses, "Export CSV". The file is downloaded | No answers: a file with the header row only |
| J-18 | Limit an answer | Editor, open a question, open "Limits" (closed at first), set the fewest and the most characters or choices. Publish. On the fill page the limit stands before the field and a counter runs while typing | A limit nobody can meet (fewest above most, a number above the cap, more choices than options): the field says why and nothing is saved. Text pasted over the most stays and the mistake says by how much |
| J-19 | Pick the right input | Editor, "Add question", a list of five rows, each with a picture, the name and one line of help. Tap a row | Escape or tapping outside closes the list and adds nothing |
| J-20 | Check the answers of a Wizard and send | Fill a Wizard with Next. The last step is "Check your answers": every shown answer with "Change". "Change" opens the Page of the answer, and Next comes back to this Page. "Send" | A declaration Page without "I agree": "Tick the box to agree", and Send opens that Page. A hidden answer is not listed and not sent. With the switch off the last Page has Send |
| J-18 | Make a form from paper | Forms list, "From a scan", choose photos or a PDF, look at each question marked "Please check", "Looks right", "Open in the editor" | A poor photo: what is wrong, and "Take another picture" or "Use it anyway". A wrong question: correct, remove, merge, split or add one. A check that is open: no form yet, and the page goes to it |

## States

| Screen | Empty | Loading | Error | Filled | Long |
|---|---|---|---|---|---|
| Forms list | "No forms yet. Create your first one." | Skeleton rows | "The list could not be loaded." with "Try again" | Rows: title, status, response count | Cursor, "Show more" |
| Editor | "This form has no questions. Add the first one." | Skeleton | "This form could not be opened." with "Try again" | Rows of questions | At 100 questions the add button is off. The count "83 of 100 questions" shows from 80 |
| Responses | "No responses yet." | Skeleton | "Responses could not be loaded." | Newest first | Cursor, "Show more" |
| History | "No changes are kept yet." | Skeleton rows | "The history could not be loaded." with "Try again" | Rows: time, words, and "Version 3" on a publish row | Cursor, "Show more". A sentence says that all published versions and the last 50 other entries are kept |
| Import preview | "Choose a file." | "Reading the file..." | The list of places and reasons | The form page with "This is a preview. Nothing is stored yet." | A file over 256 KiB is refused before it is read |
| New form from a scan | "Photograph an empty paper form, or choose pictures or a PDF." and that nothing is uploaded | "Reading page 2 of 4, reading the words..." | A sentence why the file was refused, "This picture is hard to read" with the reasons, or "No questions were found" | The review: how many questions, how many checks are open and how many are required, the current question with its part of the paper, "Please check", "Ready", "Not used" | After the browser closed the page: where it stopped, and the advice to use a computer or an empty form |
| Fill page | A form with no questions says so | Skeleton | "This form is not available." for unknown, unpublished and closed, with the reason in plain words | Questions | One long page, all mistakes together. A Wizard shows one Page at a time (D-92), then the Page to check answers |
| Page to check answers (last step of a Wizard) | A Wizard with nothing shown has no steps, so there is no such Page | None, it is drawn from what is typed | A mistake found at Send opens the Page of the first one, with its mistakes and the count | Each shown answer under its Stage and Page, each with "Change", and "Send" | One list of up to 100 answers. Hidden answers are not listed. An answer not given reads "Not answered" |
| Closing Page (after a send) | None | "Sending..." on the button | The send failed: the sentence stays above Send and what was typed is kept | "Thank you", the words of the designer or "Your answer was sent.", and "Send another answer" | Line breaks of the words are kept |

Save state in the editor, always visible next to the title, as text and not only colour:

| State | Text |
|---|---|
| Changes wait for the timer | "Unsaved changes" |
| Request in flight | "Saving..." |
| Server has it | "All changes saved" |
| Request failed or offline | "Not saved. Trying again." The editor keeps the changes and retries. |
| Another save came first | "This form changed elsewhere. Reload to see it." The local copy is kept until the person decides. |

## Layout

The look of the inputs is in the section Look below (D-68).

| Width | Editor | Fill page |
|---|---|---|
| Up to 719 px (phone) | A list of short rows: number, label, a tag for the input, an indent for a conditional question. A tap opens the question over the whole screen with a Back button. | One column |
| 720 px and wider | The list on the left, the open question beside it. | One column, at most 40 rem wide |

On a phone, while a question is open it covers the list. Everything behind it (the list, the toolbar, "Delete form") is inert: Tab cannot reach it, a tap does nothing and a screen reader does not read it. "Back" returns focus to the row that was opened. The same holds for a dialog and for pick-up mode over the controls they cover. While a question is picked up with Move the list shrinks to short rows, one line each with the number and the label, so that a long form fits on one screen. While a question is dragged nothing shrinks and nothing moves: the rows keep their size, the places are thin lines between them, and the bars "Choose a place" and "Moved" lie over the lower edge of the screen. Every lit place is a button of 44 px at least.

Touch targets are at least 44 by 44 px. Text scales to 200 percent without loss. Tab order follows reading order. Up and down buttons on each row move a question. Focus stays on the moved row.

On a phone a row keeps the number and the label on one line of their own, and a long label wraps inside its own column. The tag of the input never wraps. The up and down buttons are 44 px high, not as high as the row. "Copy link" stays on one line. The Delete button on the responses page and on the forms list has space above it.

## Texts

- Buttons use verbs: "New form", "Add question", "Publish", "Close form", "Delete", "Undo", "Send". The screens show these words today. The toolbar with icons in the section Icons is built in Part 5 (SPEC.md).
- A condition reads: `If "Did you enjoy it?" is No`, `If "Choose your lunch" is one of Soup, Salad`, `If "Choose your lunch" is none of Soup`, `If "Email" is given`.
- An impact notice reads: `2 questions depend on "Did you enjoy it?". Choose a new condition for them or make them always visible.`
- A fill-page field mistake follows the section Look (Mistakes): "Enter an email like name@example.com". An empty required field says "Please fill in this field". No stack traces. In the editor, Publish says the same words under each empty field of the open question and under its row in the list. The two Publish refusals in `publish.ts` keep their full stop.
- Moving: "Move", "Cancel", "Moved", "Undo". The screen reader says: "Picked up Lunch. 5 places. Use the arrow keys, Enter to place, Escape to cancel." and then "Moved Lunch to position 3 of About you."
- A type change notice reads: `Going from "Multiple choice" to "Single choice" removes the limits on the number of choices.` `Going from "Message box" to "Short text" limits answers to 500 characters instead of 5000.` `Going from "Email" to "Short text" stops checking that the answer looks like an email address.`
- History words: "2 questions added, 1 moved", `Limits of "Name" changed`, "Limits of 3 questions changed", "Title changed", "Closing date set", "Published as version 3", "Restored from 12 March, 10:04", "Copied from Event feedback", "Opened from a file". The time is shown in the time of the browser. Restore asks: "This replaces the draft, including its closing date and response limit. Published versions and responses stay. You can go back from the history."
- A mistake in a single choice question reads "Pick one of the options"
- Limits of a multiple choice question: "Choose at least 2 of these" and "Choose at most 3 of these"
- Add question list (F-ADD-01): a list of rows, not a row of buttons. One row is one button of 44 px or more in height and the full width of the list. It holds a small picture of the control, drawn in the project as SVG and hidden from a screen reader, the name (a heading of the row) and one help line below it. The accessible name of the row is the name followed by the help line. The picture shows the control: a single line box, a tall box, a box with an at sign, round buttons with one filled, tick boxes with two ticked. Help lines: Short text, "One line, such as a name". Message box, "Several lines of text". Email, "Checks that it looks like an email address". Single choice, "People pick one answer". Multiple choice, "People pick one or more answers". Phone, "With country code" (a phone, with a small box before the number). Address, "With country" (a country box above a box of three lines). Web address, "Only links that start with http or https" (a globe in a long box). Number, "A number, with an optional unit and limits". Yes or no, "Two buttons, Yes and No". Dropdown, "A list with a search box, for many options". Star rating, "People give a number of stars". I agree, "A box to tick, such as for the terms". The picture uses the text colour, so it keeps the contrast of 4.5 to 1 (3 to 1 for a graphic) in every state.
- The "Limits" section of the editor (F-LIM-01): a closed section under "Show this question", opened by its title button, with `aria-expanded`. Its title says when something is set, such as "Limits (set)". Short text and message box show "Fewest characters" and "Most characters", the most field with the cap as its placeholder and help: "Without a number, answers may have up to 500 characters." (5000 for the message box). Multiple choice shows "Fewest choices" and "Most choices". A number that cannot be met shows a sentence beside its field and is not saved: "The fewest cannot be above the most.", "The most cannot be above 500.", "The fewest cannot be above 500.", "The most must be at least 1.", "The fewest cannot be above the number of options (4)." An empty field means no limit.
- Limits on the fill page (F-LIM-02): the limit stands before typing, as text under the label: "At most 100 characters", "At least 3 characters", "Between 3 and 100 characters", "Choose at least 2 of these", "Choose at most 3 of these". While typing a counter shows "12 of 100 characters". The counter is a polite live region that speaks after a pause and not on every key, and it is also shown on its own line, not only as colour. The text is never cut. When over the most the mistake reads "Your answer is 2 characters too long", when under the fewest "Your answer is 3 characters too short" ("Your answer is 1 character too long", "Your answer is 1 character too short" for one). An optional question that is empty has no mistake from its fewest.
- A type change that drops limits reads: `Going from "Message box" to "Short text" limits answers to 500 characters instead of 5000.` (when a most above 500 is set, the notice names it: `Going from "Message box" to "Short text" removes the most of 1200 characters, because short text takes 500.`). Undo brings the limits back.
- Closed forms on the fill page: "This form closed on 3 March 2028." and "This form has all the answers it takes." The fill page never shows how many answers there are.
- The simple inputs of Part 3 (fill page): a phone mistake reads "Enter a number like 8123 4567" (the example number comes from the chosen country, see the phone bullet below), and "Start the phone number with +, like +65 8123 4567" when there is no country; a web address mistake reads "Start the web address with https://"; a number mistake reads "Use digits only, like 12.5", "Enter a number of at least 0", "Enter a number of at most 1000", "Use at most 2 decimals here" or "Enter a whole number without decimals"; yes/no "Pick either yes or no"; a rating "Pick a rating from 1 to 5"; an unticked required box "Tick the box to agree". The hint of a number reads "Between 0 and 1000, up to 2 decimals". A doubtful number asks "Which number do you mean by 1,234?" with two buttons, and Send says "Choose which number you mean" until one is pressed. A dropdown: typing narrows the list, the arrow keys move, Enter chooses, Escape closes, and "No option matches" shows when nothing fits. Each star of a rating is named "3 stars" for a screen reader. "I agree" is one tick box with the question as its text, never ticked in advance.
- The counter of a limited text is two elements: the visible "12 of 100 characters" changes on every key and is not a live region, and the same sentence in a hidden polite live region follows after 800 ms without typing (F-LIM-07).
- The Limits section of a number has "Unit", "Smallest number", "Largest number" and "Decimals". A rating has "Number of stars" with "From 3 to 10 stars. Without a number there are 5." A phone shows its fixed most ("At most 15 digits with the country code.") and one field, "Start country" (the searchable country field, Singapore when nothing is set, with the help "Shown first. People can choose another country."). A web address shows its fixed most ("At most 2048 characters.") and no field. An address shows the fixed most of each part and one field, "Start country" (the same searchable country field as the phone, Singapore when nothing is set, with the help "Shown first. People can choose another country."). There are no radio buttons for a kind. The settings of a slider, a range slider, a number, a rating, a phone and an address are open when the question is opened, and the phone shows its Start country before its fixed most. A question of two options shows "Yes or no fits 2 options better." with the button "Change to Yes or no", and with 8 options or more "Dropdown fits 8 options better."
- Mistakes of an open question (F-QST-09): a field is checked when the person leaves it, with Tab or with a tap or click somewhere else. An empty question text or option then shows the red edge and the sentence under it, the same sentences as after Publish. A field that was not left shows nothing, and nothing turns red while the first text is typed. The sentence comes with `role="alert"`, so a screen reader says it once, and the focus stays where the person put it. Switching to another window or tab does not count as leaving. Space for the sentence is kept under a field from the start, always one line high whether the sentence is there or not (T-QST-023), so the sentence does not push a button down between the press and the release: a tap on "Add option", "Remove", "Back to the list" or another field still hits. "Back to the list" stays on the question while something is missing, shows every mistake and moves the focus to the first one. "Delete question" always works, and Undo brings the question back. On a wide screen another question can be chosen in the list, and the row of the unfinished one shows in red what is missing.
- Phone on the fill page (F-INP-15): under one label, the calling code ("Country", shown as "+65") and then "Phone number". "Country" is the search field of the dropdown, and its rows read "Singapore (+65)". A chosen country shows its code again. Typing narrows the list by name, short name (ISO) or calling code, so "my", "Malaysia" and "+60" all find Malaysia, and no flag is drawn. The number box takes the number with its area code, and the typed spaces, hyphens, dots and brackets stay as typed. A number that starts with + or is pasted with its country code changes the country field and keeps the typed text. A shared code such as +1 keeps the chosen country when the number fits it. Tokens: `tel-country-code` on the country field and `tel-national` on the number field. The number box opens a telephone keyboard. The error stands under the number box in red.
- Address on the fill page (F-INP-16): one group (`fieldset`) named by the question label (`legend`), and each part has its own visible label and its own error under it. The first field is always "Country" (`country`, the searchable field of the phone, Part 5 changes how it is shown, see F-ADR-01 in SPEC.md, it starts with the Start country of the question or Singapore). For Singapore the parts are "Block or house number and street" (`address-line1`), "Unit number, optional" (`address-line2`), "Building name, optional" (no token, because the standard has none) and "Postal code" (`postal-code`, numeric keyboard, 6 digits, spaces are ignored). For another country the parts are "Address" (`street-address`, a box of up to 5 lines, with the help "as you would write it on an envelope") and "Postal code, optional" (`postal-code`, text keyboard). When the person changes the country, the text in the street or address box and in the postal code stays, and the unit and the building come back when Singapore is chosen again. Messages: "Please fill in this field" (for the street, the address and the postal code), "Enter a postal code of 6 digits", "Pick a country from the list", "Use at most 200 characters here" (the number is the fixed most of the part: 200 for the street, 20 for the unit, 100 for the building, 500 for the address of another country, 20 for a postal code of another country) and "Use at most 5 lines in total" for the address box. Only the start country with nothing else typed is not answered. A required address with a part missing marks only that part. An address that is not required and has more than the country typed marks the missing parts. The page says nothing about whether the address exists and offers no search.
- History words for these inputs: `Start country of "Mobile" changed from Singapore to Malaysia.` and `Start country of "Address" changed from Singapore to Malaysia.` A type change of an address to the message box says: `Going from "Address" to "Message box" turns the parts into one text, with one part on each line.` A type change of a phone to short text also says that the start country goes. The old field `addressKind` has no history words, because it is no longer written.
- The other inputs of Part 3 (fill page): a slider is one line that starts empty. The line has one thumb (two for a range slider). A number such as 12,345 stays whole until it is long (T-SLD-003). The short form is in the section Look. Before an answer a dash stands in the box. The line under the track says "Tap the circle for 0" on a slider and "Tap a circle for 0 to 100" on a range slider, with the ends of that scale, and "Tap the other circle" when one of two is missing. It goes when the answer is whole. A tap on the thumb or Space sets the value where the thumb stands. A screen reader hears "Not answered" and how to answer. Both ends of the scale stand under the line for everybody, short from 10,000 on. The step is for a screen reader only. A press or a drag of a mouse or a finger on the line sets the value in the steps of the designer, a finger that scrolls the page sets nothing, and an x named "Clear" takes the answer back. The hint reads "Between 0 and 10, in steps of 2". Mistakes: "Use steps of 2, starting from 0", "Enter a number of at most 10", "Enter both the From and To values", "From cannot be higher than To". A range slider has "From" and "To": one line with two thumbs. A date is a box with the placeholder YYYY-MM-DD and a calendar button named `Open the calendar for "Birthday"`. The calendar is a group named "Calendar" with "Previous month", "Next month" and the days named "29 February 2024". Mistakes: "Enter a real day as YYYY-MM-DD", "Choose a day between 2020-01-01 and 2030-12-31", "The end is before the start", "Enter both the start and end days", "Enter a time like 09:30", "Enter both a day and a time". The time zone is shown as "Time zone: UTC+08:00". A ranking says "Not ranked yet. Move an option, or Keep this order." and has buttons named `Move "Tea" up` and `Move "Tea" down`. The move is announced: "Tea is now number 2 of 3." Mistake: "Rank every option once."
- Add question list, rows of the slider, range slider, date, date range, time, date and time and ranking: Slider, "Drag along a scale, with a number box". Range slider, "Two values on one scale, a low and a high". Date, "A day from a calendar, or typed". Date range, "A first day and a last day". Time, "A time of day, such as 09:30". Date and time, "A day and a time with its time zone". Ranking, "People put the options in order".
- The Limits section of a slider and a range slider has "Smallest number", "Largest number" and "Step" (placeholders 0, 100 and 1). A date, date range, time and date and time have "Earliest day" and "Latest day", "Earliest time" and "Latest time", or "Earliest moment" and "Latest moment". A type change that drops a step reads `Going from "Slider" to "Number" removes the step (5).`, and one from date to date and time `removes the earliest day (2024-01-01) and the latest day (2024-12-31).`
- The overview above the responses: a heading "Overview", then one item per question with its label, the number of answers ("3 answers", "1 answer"), a count per option with a bar for choices, yes/no, dropdown, rating and "I agree", and "Smallest 1.5, Largest 10, Mean 5" for a number or a slider.
- The Page to check answers, the declaration Page, information text and the closing Page (F-RVW-01, F-DCL-01, F-INF-01, D-96 to D-100): the last step reads "Step 4 of 4: Check your answers" and its title is "Check your answers". Each answer stands under the title of its Stage and of its Page, as a question, the answer and a button "Change" of 44 px. A screen reader hears "Change Your name", because the question follows "Change" in a hidden span. An answer that was not given reads "Not answered". Completing a Stage shows no summary of it. Next after a change returns here, and Send finds a mistake and opens its Page. A declaration Page reads as the other Pages, with a coloured edge on its block, the words, "I agree" (never ticked in advance, mistake "Tick the box to agree") and, if the designer wrote them, "Full name" and "Date". An information text is a paragraph of plain words, with the answers of earlier questions in it as text, and it has no help line of its own. The closing Page says "Thank you" and the words of the designer, or "Your answer was sent." It has no reference number. The help line that the editor shows beside an information text says: give the time it takes only if somebody measured it, and say what to have at hand (F-INF-01, a later batch).
- Example content in tests and screenshots is made up and neutral: "Lunch order", "Event feedback".

## Form guidance from Part 4

Note: this guidance applies from Part 4. Parts 1 to 3 are not changed.

- Required or optional (D-58): a required question shows the word `(required)` beside its label, as the fill page does today. It is never only a star or a colour, and it is the same in the whole form. A part of a group that is optional says `optional` in its label, as the address does.
- Scan review (Part 4): it is a chosen exception (ours, not forms.md). It is used once, but it is an edit screen whose fields the designer corrects one by one, so it checks a visited field on leaving, as D-53. The cost: a long scan review can show many marks at once, so the count of marks left stays visible. The marks "Please check" stay visible with words and not only colour.
- Fill screens of Part 5 (D-63): for a form filled once, mistakes show on Next and on Send, not on leaving the field. That is "ours" in forms.md. Two studies with 77 and 90 people (measured) found that checking on leaving left the most mistakes. The editor and the scan review keep checking on leaving a visited field (D-53). A long page shows the count of mistakes and the way to the first one.
- Back never checks and never loses anything. The progress is written as "Step 2 of 4" only when it is true, counting what is left for this person. There is no time limit. After sending, the page says that it worked and what happens next.
- The items listed under "Candidates from forms.md" in the UI and UX step of SPEC.md, and the differences in D-66, are not yet rules. Until the owner decides them, the screens of Parts 1 to 3 stay as built.

## Look

The look of every input. The values live in `packages/web/src/styles.css`, the reasons in DECISIONS.md. Forms of the fill page use it. The editor and the lists share the colours, the corners and the focus ring.

### Principles

1. One look for every input: the same edge, the same corner, the same blue.
2. Soft corners and few lines. A group has no frame. Space keeps it together.
3. The whole thing is pressed, not a small mark inside it.
4. Show only what helps now. Limits that the control already shows are for a screen reader only.
5. Nothing moves when something opens, is chosen or goes wrong, except the line of a mistake.
6. Colour is never the only sign. A shape, an edge or words always say the same.

### Values

| Name | Value | Used for |
|---|---|---|
| `--text` | #1b1f24 | Text |
| `--muted` | #4a5560 | Help, small labels, icons (7.6 to 1 on white) |
| `--edge` | #7f8b98 | Edge of a field or a choice (3.5 to 1 on white, at least 3 is needed) |
| `--line` | #b8c0c8 | Lines that only divide, never the only edge of a field |
| `--paper`, `--wash` | #ffffff, #f3f5f7 | Page, quiet areas |
| `--accent` | #0b4f9c | Chosen, main button, links (8 to 1 on white) |
| `--accent-wash`, `--accent-pale` | #edf3fa, #c5d7ec | A chosen card, the part of a scale that is not chosen |
| `--ok` | #17603a | Saved and published, always with the word (7.6 to 1 on white) |
| `--bad`, `--bad-wash` | #a3231a, #fdf0ee | Mistakes and problems, always with words (7.5 to 1 on white) |
| `--focus` | #1a73e8 | Focus ring, always visible, at least 2 px (4.5 to 1 on white) |
| `--corner-s` | 6 px | Small marks, such as a tick box |
| `--corner` | 10 px | Fields, cards, buttons, number boxes |
| `--corner-l` | 14 px | What lies over the page: lists, the calendar |

Two colours carry meaning, `--ok` for saved and `--bad` for a problem, and each always comes with a word or an icon. Text has a contrast of at least 4.5 to 1. The font is the system font stack, no web fonts.

Sizes: a field on the fill page is 48 px high (44 px elsewhere), a choice card is at least 48 px high, and every target is at least 44 by 44 px. Text is 16 px. Small labels and mistakes are 14 px, and a few small texts (the weekdays of the calendar, the tags and counts of the editor) are 13.6 or 14.4 px. Space between two questions is 20 px. Between two cards it is 8 px, side by side and one under the other. The lists and the calendar that lie over the page have the shadow `0 8px 28px rgb(27 31 36 / 18%)`. The number box of a slider has a smaller one.

### Inputs

- **Text, number, email, web address**: one box. The unit of a number stands inside, on the right.
- **Choices, yes or no, "I agree"**: each option is a card. Chosen: blue edge of 2 px, pale blue ground, filled mark. Round marks for one answer, square marks for several. Short options stand side by side.
- **Dropdown**: an arrow inside on the right. The list lies over the page.
- **Date**: the calendar button stands inside the box. The calendar lies over the page and closes with Escape, with a choice or with a press outside it. Typing always works.
- **Two fields that belong together** (start and end, day and time): side by side where both fit, otherwise one under the other.
- **Phone**: one row, the calling code and then the number. The open country search takes the whole row.
- **Address**: one part under the other at every width, each with a small label.
- **Stars**: 44 px each. Filled up to the chosen one, an outline is not.
- **Slider**: one line, thumbs of 28 px. The number stands in a box above its thumb and travels with it, and a tap on it opens it for typing. From 10,000 on it is short (10K, 1.5M) until it is opened. Two boxes never cover each other. Dots show the steps when there are 12 or fewer. Not answered: a dash in the box, a hollow thumb, a grey line, and words that say how to answer. Both ends of the scale stand under the line in small text. An × clears the answer.
- **Ranking**: quiet rows with a thin line and the number in a circle. Arrows without boxes move a row. Nobody has to drag.

### Mistakes

- One line of 14 px under the field on the right, in red, not bold. The edge shows the mistake as far as the input has an edge of its own: a box, a dropdown, a phone or address part and a choice card have a thin red edge of 1 px. The number box of a slider has a red ring of 2 px. Stars, a ranking and a group have no edge, so there the line alone says it. In the editor the box of a question has a red edge of 2 px.
- 5 to 12 words that say what to do, no full stop at the end: "Enter a postal code of 6 digits".
- An example instead of an explanation where it helps: "Enter a number like 8123 4567".
- No codes, no blame, and no box that lists the mistakes.

### Icons

- An icon alone only where nearly everybody knows it: × to clear, arrows, the calendar, undo, redo, delete. Otherwise an icon with a word.
- The toolbar of Part 5 names more actions as icon alone (Preview, Copy, Move up, Move down, More): see F-TLB-02 in SPEC.md.
- Every icon alone has a name for a screen reader.

### Checks for a new input

390 px and 320 px without sliding sideways, 200 % zoom, keyboard only, a screen reader name, axe, high contrast, and filled, empty, focused and wrong side by side.
