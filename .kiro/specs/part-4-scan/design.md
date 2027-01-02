# Part 4: Scan a paper form, design

Refers to `SPEC.md`, `DECISIONS.md` (D-55, D-72 to D-75) and `SECURITY.md`. Requirements: `requirements.md`.

## 1. Files

| File | Purpose |
|---|---|
| `packages/core/src/scan/recognise.ts` | Words and shapes of the pages to questions. Pure functions, no browser |
| `packages/core/src/scan/segments.ts`, `choices.ts`, `cells.ts`, `guess.ts` | Its parts: words to labels, circles and squares, boxes and tables, label to input |
| `packages/core/src/scan/review.ts` | The review as data: accept, change, merge, split, add, remove, and the form at the end |
| `packages/web/scan.html`, `src/scan/main.tsx` | The page. Built only with `PF_SCAN=1` |
| `packages/web/src/scan/ScanScreen.tsx`, `ReviewPage.tsx`, `Paper.tsx` | Choosing a file, the review, the paper with its boxes |
| `packages/web/src/scan/scan.ts` | One page after the other: open, prepare, read, recognise |
| `packages/web/src/scan/open.ts` | Opens photos and PDF pages and checks the limits |
| `packages/web/src/scan/prepare.ts` | Makes the closed frame, and `readMessage` says what it may say |
| `packages/web/src/scan/frame.html`, `frame.js` | The closed frame with OpenCV.js |
| `packages/web/src/scan/readText.ts` | tesseract.js in its worker |
| `packages/web/src/scan/plugin.ts` | Vite plugin that puts the programs under `scan/` and checks the SHA-256 of `opencv.js` |
| `e2e/forms/` | Our test forms, the scripts that draw them, and the questions each should give |

## 2. Flow

1. `open.ts` checks size and number of pages. A PDF is known by `%PDF-` at its start and drawn with PDF.js. Its words are taken when a page has at least 5 as text. A photo is opened with `createImageBitmap`.
2. `frame.js` finds the sheet of paper in a photo, makes it flat and straight, evens the light, and finds marks, cells, lines and grey bands. It says how sharp and light the picture is, and whether the sheet touches the edge. It gives back two pictures: one to look at and one without lines and marks, for reading.
3. tesseract.js reads the second picture as one block. Words that it is less than 30 percent sure of are dropped (15 for words of 4 letters and more), and below 70 percent a label is marked "Please check".
4. `recognise` works in a fixed order, and what one step used the next one does not see: title, grey bands, marks, cells and tables, lines, then headings without a line. Every distance is measured with the height of the text, so the size of the picture does not matter.
5. The person reviews. `reviewToForm` makes the form with the commands of the editor, and `checkForm` checks it like a form from a file.

Only one page is open as a picture at a time. The others wait as JPEG in memory. The page that is being read is kept in `sessionStorage` under `pf-scan` and removed at the end.

## 3. Served files under `scan/`

`opencv.js` has 15.9 MB, three tesseract cores 3.9 MB each (a device loads one), the English data 3.0 MB, the rest is small. In `assets/` are the PDF worker (1.3 MB) and the script of the page (0.5 MB). A visitor downloads about 25 MB before compression, and only when a scan is made.

## 4. Policies

| Page | On the device (meta tag) | With the server (header) |
|---|---|---|
| `index.html` | The strict policy, unchanged | The strict policy, unchanged |
| `scan.html` | The strict policy and `'wasm-unsafe-eval'` | The same. The reader `scan/worker.min.js` has it too, because a worker has the policy of its own reply |
| `scan/frame.html` | `default-src 'none'; connect-src data:; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'` | The same and `frame-ancestors 'self'` |

With the server, `scan/opencv.js` and `scan/frame.js` may be loaded by a page of another origin, because the closed frame has none. Both are public code without data.

## 5. Measured on our own test forms, 2 January 2027

Right means the same text, the same input and, for a choice, the same options. Signatures count when they are listed as not used. Chromium. WebKit runs in CI against the limits of T-SCN-007.

| Test form | Questions | Right, words from the PDF | Right, words read from the picture | Too many |
|---|---|---|---|---|
| 1 One page without sections | 15 | 15 | 15 | 0 |
| 2 Sections, letter boxes | 17 | 17 | 17 | 0 |
| 3 Four pages with tables | 76 | 76 | 76 | 0 |
| 4 Three stages | 44 | 44 | 44 | 0 |
| 5 Form 2 as an image | 17 | no PDF | 17 | 0 |
| 6 Form 1 as a good photo | 15 | no PDF | 15 | 0 |
| 7 Page 2 of form 3 as a poor photo | 30 | no PDF | 3 | 34 |
| 8 Typed lines, marks behind the answer | 17 | 17 | 17 | 0 |
| 9 Everything in cells | 16 | 16 | 16 | 0 |

Read these numbers with care. The forms are our own, printed cleanly, and the two photos are made by a program. The rules were improved with them, so real papers will do worse. The first try on a new form says more: form 8 gave 11 of 17 with the words of the PDF and 13 of 17 from the picture, and form 9 gave 16 of 16 and 2 too many. Rules for what was missed were added after that. The poor photo shows what a blurred and dark picture gives, and the page warns before it reads one.

## 6. Test forms

The scripts in `e2e/forms/` draw the files and write `expected-fields.json`. They are run by hand and never in CI: `pip install -r requirements.txt`, `python forms.py`, `python photos.py`. The same versions give the same pictures. The bytes of the PDFs also depend on the zlib of the Python that runs them.
