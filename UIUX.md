# UIUX.md

Journeys, states, layout and texts of Part 1. Requirements are in `.kiro/specs/part-1-start-to-end/requirements.md`. The product is called Portable Forms. No screen shows the word "demo" or the words "Form Builder".

## Screens

| Screen | Hash route | Who |
|---|---|---|
| Forms list | `#/` | Designer |
| Editor | `#/forms/<id>` | Designer |
| Answers | `#/forms/<id>/answers` | Designer |
| Fill page | `#/f/<id>` | Respondent |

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
| J-10 | Delete a form | Forms list or editor, "Delete", confirm. The form, its versions and its answers go | Same as J-7 |

## States

| Screen | Empty | Loading | Error | Filled | Long |
|---|---|---|---|---|---|
| Forms list | "No forms yet. Create your first one." | Skeleton rows | "The list could not be loaded." with "Try again" | Rows: title, status, answer count | Cursor, "Show more" |
| Editor | "This form has no questions. Add the first one." | Skeleton | "This form could not be opened." with "Try again" | Rows of questions | At 100 questions the add button is off. The count "83 of 100 questions" shows from 80 |
| Answers | "No answers yet." | Skeleton | "Answers could not be loaded." | Newest first | Cursor, "Show more" |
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

Touch targets are at least 44 by 44 px. Text scales to 200 percent without loss. Tab order follows reading order. Up and down buttons on each row move a question. Focus stays on the moved row.

On a phone a row keeps the number and the label on one line of their own, and a long label wraps inside its own column. The tag of the input never wraps. The up and down buttons are 44 px high, not as high as the row. "Copy link" stays on one line. The Delete button on the answers page and on the forms list has space above it.

## Texts

- Buttons use verbs: "New form", "Add question", "Publish", "Close form", "Delete", "Undo", "Send".
- A condition reads: `If "Did you enjoy it?" is No`, `If "Choose your lunch" is one of Soup, Salad`, `If "Choose your lunch" is none of Soup`, `If "Email" is given`.
- An impact notice reads: `2 questions depend on "Did you enjoy it?". Choose a new condition for them or make them always visible.`
- A mistake sits beside its question, with a sentence: "Enter an email address, for example name@example.com." No codes, no stack traces.
- Example content in tests and screenshots is made up and neutral: "Lunch order", "Event feedback".

## Colour and type

Two colours for meaning (saved, problem) and always a word or an icon with it. Contrast of text at least 4.5 to 1. Focus ring always visible. System font stack, no web fonts.
