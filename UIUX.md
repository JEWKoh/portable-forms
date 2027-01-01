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
| J-6 | Read answers | Editor, "Answers", newest first, with question labels | No answers yet: an empty state |
| J-7 | Delete an answer | On an answer, "Delete", confirm | Confirm is the only step that cannot be undone, and it says so |
| J-8 | Run on the device | Open the Pages address. Same screens. The forms list says where data is kept | Site data cleared: the list is empty again. The Known limitations say so |
| J-9 | Close a form | Editor, "Close". The link now says the form takes no more answers | none |
| J-10 | Delete a form | Forms list or editor, "Delete", confirm. The form, its versions, its answers and its history go | Same as J-7 |
| J-11 | Organise the questions | Add a section, give it a title. Move a question: tap "Move", the possible places light up, tap one (or drag the question, or use Up and Down). "Moved" and "Undo" appear. Open "Preview" to see the form as a respondent does | Escape or "Cancel" leaves pick-up mode. A drop outside a lit place changes nothing. A condition that now points forward is named |
| J-12 | Change the type of a question | Open a question, "Change type", pick a type from the short list. A notice says what is lost and asks "Change type" or "Cancel" | A type that does not fit is not offered. Cancel changes nothing |
| J-13 | Start from a copy | Forms list, "Copy" on a row. A new draft "Copy of ..." opens | The old form is of a newer format: "This form was made by a newer version of Portable Forms." |
| J-14 | Go back to an earlier state | Editor, "History". Open an entry to see the form as it was, "Compare" to see the differences, "Restore", read the sentence, confirm | No entries yet: "No changes are kept yet." The form changed elsewhere: "This form changed elsewhere. Reload to see it." |
| J-15 | Take a form to another place | Editor, "Save as file". On another device or browser: forms list, "Open file", read the preview, "Use this form" | A wrong file: each problem as a place and a reason, nothing stored. A newer file: "This file was made by a newer version of Portable Forms." |
| J-16 | Close a form by date or count, and share it | Editor, "Closing and limit": set a date and time, set a number of answers. Publish. The link has a QR code beside it | The date is in the past: the form takes no answers at once and the editor says so. A full form: the fill page says "This form has all the answers it takes." |
| J-17 | Take the answers into a spreadsheet | Answers, "Export CSV". The file is downloaded | No answers: a file with the header row only |

## States

| Screen | Empty | Loading | Error | Filled | Long |
|---|---|---|---|---|---|
| Forms list | "No forms yet. Create your first one." | Skeleton rows | "The list could not be loaded." with "Try again" | Rows: title, status, answer count | Cursor, "Show more" |
| Editor | "This form has no questions. Add the first one." | Skeleton | "This form could not be opened." with "Try again" | Rows of questions | At 100 questions the add button is off. The count "83 of 100 questions" shows from 80 |
| Answers | "No answers yet." | Skeleton | "Answers could not be loaded." | Newest first | Cursor, "Show more" |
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

On a phone, while a question is open it covers the list. Everything behind it (the list, the toolbar, "Delete form") is inert: Tab cannot reach it, a tap does nothing and a screen reader does not read it. "Back" returns focus to the row that was opened. The same holds for a dialog and for pick-up mode over the controls they cover. While a question is held or picked up the list shrinks to short rows, one line each with the number and the label, so that a long form fits on one screen. Every lit place is a button of 44 px at least.

Touch targets are at least 44 by 44 px. Text scales to 200 percent without loss. Tab order follows reading order. Up and down buttons on each row move a question. Focus stays on the moved row.

On a phone a row keeps the number and the label on one line of their own, and a long label wraps inside its own column. The tag of the input never wraps. The up and down buttons are 44 px high, not as high as the row. "Copy link" stays on one line. The Delete button on the answers page and on the forms list has space above it.

## Texts

- Buttons use verbs: "New form", "Add question", "Publish", "Close form", "Delete", "Undo", "Send".
- A condition reads: `If "Did you enjoy it?" is No`, `If "Choose your lunch" is one of Soup, Salad`, `If "Choose your lunch" is none of Soup`, `If "Email" is given`.
- An impact notice reads: `2 questions depend on "Did you enjoy it?". Choose a new condition for them or make them always visible.`
- A mistake sits beside its question, with a sentence: "Enter an email address, for example name@example.com." No codes, no stack traces.
- Moving: "Move", "Cancel", "Moved", "Undo". The screen reader says: "Picked up Lunch. 5 places. Use the arrow keys, Enter to place, Escape to cancel." and then "Moved Lunch to position 3 of About you."
- A type change notice reads: `Going from "Choose several" to "Choose one" removes the limits on the number of choices.` `Going from "Message box" to "Short text" limits answers to 500 characters instead of 5000.` `Going from "Email" to "Short text" stops checking that the answer looks like an email address.`
- History words: "2 questions added, 1 moved", "Title changed", "Closing date set", "Published as version 3", "Restored from 12 March, 10:04", "Copied from Event feedback", "Opened from a file". The time is shown in the time of the browser. Restore asks: "This replaces the draft, including its closing date and answer limit. Published versions and answers stay. You can go back from the history."
- Limits of a choose several question: "Choose at least 2." and "Choose at most 3."
- Closed forms on the fill page: "This form closed on 3 March 2028." and "This form has all the answers it takes." The fill page never shows how many answers there are.
- Example content in tests and screenshots is made up and neutral: "Lunch order", "Event feedback".

## Colour and type

Two colours for meaning (saved, problem) and always a word or an icon with it. Contrast of text at least 4.5 to 1. Focus ring always visible. System font stack, no web fonts.
