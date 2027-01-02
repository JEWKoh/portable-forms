# Part 4: Scan a paper form, requirements

Refers to `SPEC.md` and does not repeat it. F-SCN-01 to F-SCN-05 and F-SUG-02 are written there. Format of a requirement: WHEN or IF, THE system SHALL. Scenarios are in `features/scan.feature`.

F-SCN-06, the scan check page, did its work on 2 January 2027 and is removed: the owner ran it nine times on an iPhone 16 Pro Max without a crash, the built-in form in 0.6 to 1.1 seconds, and two camera photos full of small print in 6.9 and 7.5 seconds. So scanning is on for phones (D-74). Older phones are not tested.

## Limits

| Limit | Value |
|---|---|
| Size of one file | 20 MB |
| Size of one picture | 50 megapixels |
| Pages, all files together | 10 |
| Longest side that is read | 2,200 pixels. A larger picture is made smaller |
| Questions of a form | 100, as in the editor |

## F-SCN-07: Open photos or a PDF

- R1. The list of forms SHALL offer "From a scan" in a build with `PF_SCAN=1`, on the device and with the server. Without it there is no link and no page.
- R2. THE page SHALL take one or more photos, or a PDF, and read all pages in order. Words that a PDF holds as text are taken from there and not read from the picture.
- R3. Everything SHALL run on the device. Nothing is sent, nothing comes from another server, and the pictures are only in memory until the form opens or the page closes.
- R4. A file over a limit, a PDF that cannot be opened and a file that is no picture SHALL be refused with a sentence that says why.
- R5. WHEN a photo is blurred, dark or cut off THE page SHALL say so before the words are read, and let the person take another picture or go on (D-73).
- R6. WHEN the browser closed the page while reading THE page, opened again, SHALL say where it stopped and suggest a computer or an empty form.
- R7. WHEN no question is found THE page SHALL offer another picture or an empty form.

## F-SCN-08: Recognise the questions

- R1. THE rules SHALL choose the input from the shapes and words (D-55): circles are a single choice, squares a multiple choice, three or more circles without words between them a star rating, one square with a sentence "I agree", a tall empty box a message box, and a line, a box, a cell or letter boxes a short text.
- R2. THE rules SHALL choose email, phone, web address, date, time, number or address from the label.
- R3. A label stands left of the answer, above it, under it, inside the cell, or in the cell before.
- R4. Headings become Sections. The largest text at the top of the first page becomes the title.
- R5. Text that asks nothing SHALL be listed under "Not used" with a reason.

## F-SCN-09: Review and open in the editor

- R1. THE review SHALL show each question with its part of the paper, its text, kind, options and whether it is required. What is doubtful says why, is marked "Please check" and comes first. The others are under "Ready".
- R2. The person SHALL be able to correct, remove, merge with the next, split and add a question, and undo the last of these. A press on the paper opens the question there, or adds one. All of it also works with the keyboard.
- R3. WHEN a check is open THE page SHALL NOT make a form. It says how many are open and goes to the first one.
- R4. THE result SHALL be a draft that passes the same checks as every other form, opened in the editor.

## Tests

| Test | What it shows | Where it is |
|---|---|---|
| T-SCN-001 | From the list of forms to the editor, with the keyboard, and nothing leaves the device | `e2e/tests/scan.spec.ts` |
| T-SCN-002 | What the closed frame may say. Everything else is not heard | `packages/web/src/scan/prepare.test.ts` |
| T-SCN-003 | The frame of OpenCV reaches no network, no storage and not the page | `e2e/tests/scan.spec.ts` |
| T-SCN-004 | A file that is too large or too long, a broken PDF and a file that is no picture are refused in words | `e2e/tests/scan.spec.ts` |
| T-SCN-005 | After the browser closed the page, the page says where it stopped, once | `packages/web/src/scan/ScanScreen.test.tsx` |
| T-SCN-006 | The policies, in the device build and in the headers of the server | `packages/web/src/scan/csp.test.ts`, `packages/server/src/security.test.ts` |
| T-SCN-007 | Our test forms: the fewest right questions and the most too many | `e2e/tests/scan.spec.ts` |
| T-SCN-008, T-SCN-014 | A poor photo is named before the words are read | `e2e/tests/scan.spec.ts`, `packages/web/src/scan/prepare.test.ts` |
| T-SCN-009 | A press on the paper opens or adds a question | `e2e/tests/scan.spec.ts` |
| T-SCN-010, T-SCN-011 | The rules, one by one, and what has to be checked | `packages/core/src/scan/recognise.test.ts` |
| T-SCN-012, T-SCN-013 | The review, and the form that comes out of it | `packages/core/src/scan/review.test.ts` |
| T-SCN-015, T-SCN-016 | The screens | `packages/web/src/scan/ScanScreen.test.tsx` |
| T-SCN-017 | "From a scan" is there only in a build that holds the scan | `packages/web/src/screens/FormsList.test.tsx` |
| T-SCN-018 | The scan works with the server too | `e2e/tests/scan.spec.ts` |
| T-SCN-019 | A PDF that leaves out its font still shows its words | `e2e/tests/scan.spec.ts` |
| T-SUG-003, T-SUG-004 | Let the browser fill this in (F-SUG-02) | `packages/core/src/inputs/purpose.test.ts`, `packages/web/src/screens/EditorPhoneAddress.test.tsx`, `packages/web/src/formpage/PhoneAddress.test.tsx` |

The browser tests are skipped unless `PF_SCAN=1`. CI sets it.
