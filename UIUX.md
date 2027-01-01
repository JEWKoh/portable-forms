# UIUX.md

Journeys, states, layout and texts of Parts 1 and 2. Requirements are in `.kiro/specs/part-1-start-to-end/requirements.md` and `.kiro/specs/part-2-full-editor/requirements.md`. The product is called Portable Forms. No screen shows the word "demo" or the words "Form Builder".

## Screens

| Screen | Hash route | Who |
|---|---|---|
| Forms list | `#/` | Designer |
| Editor | `#/forms/<id>` | Designer |
| Answers | `#/forms/<id>/answers` | Designer |
| Fill page | `#/f/<id>` | Respondent |
| History | `#/forms/<id>/history` and `#/forms/<id>/history/<entry>` | Designer |
| Import preview | `#/import` | Designer |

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

## States

| Screen | Empty | Loading | Error | Filled | Long |
|---|---|---|---|---|---|
| Forms list | "No forms yet. Create your first one." | Skeleton rows | "The list could not be loaded." with "Try again" | Rows: title, status, response count | Cursor, "Show more" |
| Editor | "This form has no questions. Add the first one." | Skeleton | "This form could not be opened." with "Try again" | Rows of questions | At 100 questions the add button is off. The count "83 of 100 questions" shows from 80 |
| Responses | "No responses yet." | Skeleton | "Responses could not be loaded." | Newest first | Cursor, "Show more" |
| History | "No changes are kept yet." | Skeleton rows | "The history could not be loaded." with "Try again" | Rows: time, words, and "Version 3" on a publish row | Cursor, "Show more". A sentence says that all published versions and the last 50 other entries are kept |
| Import preview | "Choose a file." | "Reading the file..." | The list of places and reasons | The form page with "This is a preview. Nothing is stored yet." | A file over 256 KiB is refused before it is read |
| Fill page | A form with no questions says so | Skeleton | "This form is not available." for unknown, unpublished and closed, with the reason in plain words | Questions | One long page, all mistakes together |

Save state in the editor, always visible next to the title, as text and not only colour:

| State | Text |
|---|---|
| Changes wait for the timer | "Unsaved changes" |
| Request in flight | "Saving..." |
| Server has it | "All changes saved" |
| Request failed or offline | "Not saved. Trying again." The editor keeps the changes and retries. |
| Another save came first | "This form changed elsewhere. Reload to see it." The local copy is kept until the person decides. |

## Layout

| Width | Editor | Fill page |
|---|---|---|
| Up to 719 px (phone) | A list of short rows: number, label, a tag for the input, an indent for a conditional question. A tap opens the question over the whole screen with a Back button. | One column |
| 720 px and wider | The list on the left, the open question beside it. | One column, at most 40 rem wide |

On a phone, while a question is open it covers the list. Everything behind it (the list, the toolbar, "Delete form") is inert: Tab cannot reach it, a tap does nothing and a screen reader does not read it. "Back" returns focus to the row that was opened. The same holds for a dialog and for pick-up mode over the controls they cover. While a question is picked up with Move the list shrinks to short rows, one line each with the number and the label, so that a long form fits on one screen. While a question is dragged nothing shrinks and nothing moves: the rows keep their size, the places are thin lines between them, and the bars "Choose a place" and "Moved" lie over the lower edge of the screen. Every lit place is a button of 44 px at least.

Touch targets are at least 44 by 44 px. Text scales to 200 percent without loss. Tab order follows reading order. Up and down buttons on each row move a question. Focus stays on the moved row.

On a phone a row keeps the number and the label on one line of their own, and a long label wraps inside its own column. The tag of the input never wraps. The up and down buttons are 44 px high, not as high as the row. "Copy link" stays on one line. The Delete button on the responses page and on the forms list has space above it.

## Texts

- Buttons use verbs: "New form", "Add question", "Publish", "Close form", "Delete", "Undo", "Send".
- A condition reads: `If "Did you enjoy it?" is No`, `If "Choose your lunch" is one of Soup, Salad`, `If "Choose your lunch" is none of Soup`, `If "Email" is given`.
- An impact notice reads: `2 questions depend on "Did you enjoy it?". Choose a new condition for them or make them always visible.`
- A mistake sits under its field, in red words that say what to do, and the field has a red edge: "Enter an email address, for example name@example.com." An empty required field says "This field is required." No codes, no stack traces, no box that lists the mistakes. In the editor, Publish says the same words under each empty field of the open question and under its row in the list.
- Moving: "Move", "Cancel", "Moved", "Undo". The screen reader says: "Picked up Lunch. 5 places. Use the arrow keys, Enter to place, Escape to cancel." and then "Moved Lunch to position 3 of About you."
- A type change notice reads: `Going from "Multiple choice" to "Single choice" removes the limits on the number of choices.` `Going from "Message box" to "Short text" limits answers to 500 characters instead of 5000.` `Going from "Email" to "Short text" stops checking that the answer looks like an email address.`
- History words: "2 questions added, 1 moved", `Limits of "Name" changed`, "Limits of 3 questions changed", "Title changed", "Closing date set", "Published as version 3", "Restored from 12 March, 10:04", "Copied from Event feedback", "Opened from a file". The time is shown in the time of the browser. Restore asks: "This replaces the draft, including its closing date and response limit. Published versions and responses stay. You can go back from the history."
- A mistake in a single choice question reads "Pick one of the options."
- Limits of a multiple choice question: "Choose at least 2." and "Choose at most 3."
- Add question list (F-ADD-01): a list of rows, not a row of buttons. One row is one button of 44 px or more in height and the full width of the list. It holds a small picture of the control, drawn in the project as SVG and hidden from a screen reader, the name (a heading of the row) and one help line below it. The accessible name of the row is the name followed by the help line. The picture shows the control: a single line box, a tall box, a box with an at sign, round buttons with one filled, tick boxes with two ticked. Help lines: Short text, "One line, such as a name". Message box, "Several lines of text". Email, "Checks that it looks like an email address". Single choice, "People pick one answer". Multiple choice, "People pick one or more answers". Phone, "With country code" (a phone, with a small box before the number). Address, "Singapore or any country" (a box of three lines). Web address, "Only links that start with http or https" (a globe in a long box). Number, "A number, with an optional unit and limits". Yes or no, "Two buttons, Yes and No". Dropdown, "A list with a search box, for many options". Star rating, "People give a number of stars". I agree, "A box to tick, such as for the terms". The picture uses the text colour, so it keeps the contrast of 4.5 to 1 (3 to 1 for a graphic) in every state.
- The "Limits" section of the editor (F-LIM-01): a closed section under "Show this question", opened by its title button, with `aria-expanded`. Its title says when something is set, such as "Limits (set)". Short text and message box show "Fewest characters" and "Most characters", the most field with the cap as its placeholder and help: "Without a number, answers may have up to 500 characters." (5000 for the message box). Multiple choice shows "Fewest choices" and "Most choices". A number that cannot be met shows a sentence beside its field and is not saved: "The fewest cannot be above the most.", "The most cannot be above 500.", "The fewest cannot be above 500.", "The most must be at least 1.", "The fewest cannot be above the number of options (4)." An empty field means no limit.
- Limits on the fill page (F-LIM-02): the limit stands before typing, as text under the label: "At most 100 characters", "At least 3 characters", "Between 3 and 100 characters", "Choose at least 2.", "Choose at most 3.". While typing a counter shows "12 of 100 characters". The counter is a polite live region that speaks after a pause and not on every key, and it is also shown on its own line, not only as colour. The text is never cut. When over the most the mistake reads "2 characters too many", when under the fewest "3 more characters needed" ("1 character too many", "1 more character needed" for one). An optional question that is empty has no mistake from its fewest.
- A type change that drops limits reads: `Going from "Message box" to "Short text" limits answers to 500 characters instead of 5000.` (when a most above 500 is set, the notice names it: `Going from "Message box" to "Short text" removes the most of 1200 characters, because short text takes 500.`). Undo brings the limits back.
- Closed forms on the fill page: "This form closed on 3 March 2028." and "This form has all the answers it takes." The fill page never shows how many answers there are.
- The simple inputs of Part 3 (fill page): a phone mistake reads "Enter a phone number for Singapore, like 8123 4567." (the country name and the example number come from the chosen country, see the phone bullet below); a web address mistake reads "Enter a web address that starts with http:// or https://, like https://example.org."; a number mistake reads "Use digits only, with a dot for decimals, like 12.5.", "At least 0.", "At most 1000." or "At most 2 decimals."; yes/no "Pick yes or no."; a rating "Pick a rating from 1 to 5."; an unticked required box "Tick the box to agree." The hint of a number reads "Between 0 and 1000, up to 2 decimals", and its unit stands beside the box. A doubtful number asks "Which number do you mean by 1,234?" with two buttons, and Send says "Choose which number you mean." until one is pressed. A dropdown is a box with a list under it: typing narrows the list, the arrow keys move, Enter chooses, Escape closes, and "No option matches" shows when nothing fits. The stars of a rating are 44 px buttons in a row, filled up to the chosen one, each named "3 stars" for a screen reader. "I agree" is one tick box with the question as its text, never ticked in advance.
- The counter of a limited text is two elements: the visible "12 of 100 characters" changes on every key and is not a live region, and the same sentence in a hidden polite live region follows after 800 ms without typing (F-LIM-07).
- The Limits section of a number has "Unit", "Smallest number", "Largest number" and "Decimals". A rating has "Number of stars" with "From 3 to 10 stars. Without a number there are 5." A phone shows its fixed most ("At most 15 digits with the country code.") and one field, "Start country" (the searchable country field, Singapore when nothing is set, with the help "Shown first. People can choose another country."). A web address shows its fixed most ("At most 2048 characters.") and no field. An address has two radio buttons for the kind, "Singapore" (the default) and "Any country", and shows the fixed most of each part, with no other field. A question of two options shows "Yes or no fits 2 options better." with the button "Change to Yes or no", and with 8 options or more "Dropdown fits 8 options better."
- Phone on the fill page (F-INP-15): two fields under one label, "Country" and "Phone number". "Country" is the search field of the dropdown, and its rows read "Singapore (+65)". Typing narrows the list by name, short name (ISO) or calling code, so "my", "Malaysia" and "+60" all find Malaysia, and no flag is drawn. The number box takes the number with its area code, and the typed spaces, hyphens, dots and brackets stay as typed. A number that starts with + or is pasted with its country code changes the country field and keeps the typed text. A shared code such as +1 keeps the chosen country when the number fits it. The two fields stand one under the other at 320 px. Tokens: `tel-country-code` on the country field and `tel-national` on the number field. The number box opens a telephone keyboard. The error stands under the number box in red.
- Address on the fill page (F-INP-16): one group (`fieldset`) named by the question label (`legend`), and each part has its own visible label and its own error under it. Singapore: "Block or house number and street" (`address-line1`), "Unit number, optional" (`address-line2`), "Building name, optional" (no token, because the standard has none) and "Postal code" (`postal-code`, numeric keyboard, 6 digits, spaces are ignored). Any country: "Country" (`country`, the search field), "Address" (`street-address`, a box of up to 5 lines, with the help "as you would write it on an envelope") and "Postal code, optional" (`postal-code`). Messages: "Enter the block or house number and street.", "Enter a postal code of 6 digits, like 238801.", "Choose a country.", "Enter the address.", "Use at most 200 characters." (the number is the fixed most of the part: 200 for the street, 20 for the unit, 100 for the building, 500 for the address of any country, 20 for a postal code of any country) and "Use at most 5 lines." for the address box. A required address with a part missing marks only that part. An address that is not required and half filled marks the missing parts. The page says nothing about whether the address exists and offers no search.
- History words for these inputs: `Start country of "Mobile" changed from Singapore to Malaysia.` and `Kind of "Address" changed from Singapore to Any country.` A type change of an address to the message box says: `Going from "Address" to "Message box" turns the parts into one text, with one part on each line.` A type change of a phone to short text also says that the start country goes.
- The other inputs of Part 3 (fill page): a slider is a number box and a slider that start empty. The slider shows no thumb and says "Not answered" to a screen reader until it is moved or a number is typed, and "Clear" takes the answer back. The hint reads "Between 0 and 10, in steps of 2". Mistakes: "Choose a value on a step of 2, counted from 0.", "At most 10.", "Give both values.", "The lower value cannot be above the upper value." A range slider has "Lower value" and "Upper value" with a slider each. A date is a box with the placeholder YYYY-MM-DD and a calendar button named `Open the calendar for "Birthday"`. The calendar is a group named "Calendar" with "Previous month", "Next month" and the days named "29 February 2024". Mistakes: "Enter a real day as YYYY-MM-DD, like 2024-02-29.", "Choose a day between 2020-01-01 and 2030-12-31.", "The end cannot be before the start.", "Give both days.", "Enter a time from 00:00 to 23:59, like 09:30.", "Enter a day and a time with its time zone, like 2024-02-29T10:30+08:00." The time zone is shown as "Time zone: UTC+08:00". A ranking says "Not ranked yet. Move an option, or Keep this order." and has buttons named `Move "Tea" up` and `Move "Tea" down`. The move is announced: "Tea is now number 2 of 3." Mistake: "Rank every option once."
- Add question list, rows of 3B: Slider, "Drag along a scale, with a number box". Range slider, "Two values on one scale, a low and a high". Date, "A day from a calendar, or typed". Date range, "A first day and a last day". Time, "A time of day, such as 09:30". Date and time, "A day and a time with its time zone". Ranking, "People put the options in order".
- The Limits section of a slider and a range slider has "Smallest number", "Largest number" and "Step" (placeholders 0, 100 and 1). A date, date range, time and date and time have "Earliest day" and "Latest day", "Earliest time" and "Latest time", or "Earliest moment" and "Latest moment". A type change that drops a step reads `Going from "Slider" to "Number" removes the step (5).`, and one from date to date and time `removes the earliest day (2024-01-01) and the latest day (2024-12-31).`
- The overview above the responses: a heading "Overview", then one item per question with its label, the number of answers ("3 answers", "1 answer"), a count per option with a bar for choices, yes/no, dropdown, rating and "I agree", and "Smallest 1.5, Largest 10, Mean 5" for a number or a slider.
- Example content in tests and screenshots is made up and neutral: "Lunch order", "Event feedback".

## Colour and type

Two colours for meaning (saved, problem) and always a word or an icon with it. Contrast of text at least 4.5 to 1. Focus ring always visible. System font stack, no web fonts.
