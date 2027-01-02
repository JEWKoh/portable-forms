# Part 4: Scan a paper form, first step: the scan check, requirements

Refers to `SPEC.md` (the scope of Part 4 and F-SCN-06) and does not repeat it. Format of a requirement: WHEN or IF, THE system SHALL. Scenarios are in `features/scan.feature`.

This file covers only the first step of Part 4: one page that shows whether a phone can scan. The rest of Part 4 (the scan review, F-SCN-01 to F-SCN-05, and the other IDs) waits for the owner's iPhone result. Its requirements are added here when that result is known.

## Limits of the scan check

| Limit | Value |
|---|---|
| File size | 20 MB |
| Picture size | 50 megapixels |
| Pages of a PDF | 10 (only the first page is read) |
| Longest side that is read | 2,200 pixels. A larger picture is made smaller |

## F-SCN-06: The scan check page

- R1. THE on-device version SHALL have a page `scan-test.html` that shows whether this device can scan. It is built only when `PF_SCAN=1`. Without it, no such page exists.
- R2. THE page SHALL read a built-in form, a photo or the first page of a PDF. The built-in form has 4 circles, 3 squares and 2 lines, and the text "Lunch order".
- R3. THE page SHALL find the shapes and read the text, show the time of each step, and let the person copy the result.
- R4. WHEN the browser closed the page during a step THE page, opened again, SHALL say at which step it stopped.
- R5. A file over 20 MB, a picture over 50 megapixels, a PDF of more than 10 pages, or a file that is not a picture SHALL be refused with a sentence that says why. A larger picture within the limits is made smaller, to 2,200 pixels on its longest side.
- R6. Everything SHALL run on the device. Nothing is sent, nothing is kept (only the name of the running step, while it runs), and nothing comes from another server.
- R7. THE page SHALL NOT be linked from the app. WHEN the rest of Part 4 is done THE page is removed.

## Tests

| Test | What it shows | Where it is |
|---|---|---|
| T-SCN-001 | The built-in form is read three times in a row, each time with 4 circles, 3 squares, 2 lines and "Lunch order", the time of each step is shown, and nothing leaves the device | `e2e/tests/scan.spec.ts` |
| T-SCN-002 | What the frame may say: only the known kinds `ready`, `shapes` and `failed`, and whole numbers from 0 below 1,000,000. A failure text is cut to 200 characters | `packages/web/src/scantest/shapes.test.ts` |
| T-SCN-003 | The frame of OpenCV reaches no network, no storage and not the page | `e2e/tests/scan.spec.ts` |
| T-SCN-004 | A file that is too large, a PDF that is too long and a file that is no picture are refused in words. A photo and a PDF are opened | `e2e/tests/scan.spec.ts` |
| T-SCN-005 | After the browser closed the page in the middle, the page says at which step | `e2e/tests/scan.spec.ts` |
| T-SCN-006 | The policies: only `scan-test.html` may run WebAssembly, no page of ours has eval, and the frame starts from `default-src 'none'` | `packages/web/src/scantest/csp.test.ts` |

T-SCN-001, 003, 004 and 005 are skipped unless `PF_SCAN=1`. CI sets it. The scenarios are in `features/scan.feature`.
