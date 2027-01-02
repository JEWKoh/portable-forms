# Part 4: Scan a paper form, first step: the scan check, design

Refers to `SPEC.md`, `DECISIONS.md` (D-55, D-72) and `SECURITY.md`. Only what is new is here. Requirements: `requirements.md`.

## 1. Files

| File | Purpose |
|---|---|
| `packages/web/scan-test.html` | The page. Not linked from the app |
| `packages/web/src/scantest/main.ts` | Steps, times, the step kept in `sessionStorage`, the text reading, the copy button |
| `packages/web/src/scantest/picture.ts` | Opens a photo or the first page of a PDF, checks the limits, makes the picture smaller, and draws the built-in form |
| `packages/web/src/scantest/shapes.ts` | `findShapes` makes the closed frame and `readMessage` says what the frame may say |
| `packages/web/src/scantest/frame.html`, `frame.js` | The closed frame. Loads OpenCV.js, gets pixels, counts circles, squares and lines, sends numbers back |
| `packages/web/src/scantest/plugin.ts` | Vite plugin that puts the programs under `scan/` and checks the SHA-256 of `opencv.js` |
| `packages/web/src/csp.ts` | `scanCsp`, the policy of the scan page |
| `packages/web/vite.config.ts` | The second input `scan-test.html`, only when `VITE_PF_MODE=device` and `PF_SCAN=1` |
| `scripts/fetch-opencv.mjs` | Fetches OpenCV.js 5.1.0 from the official release and checks two SHA-256 values |
| `.github/workflows/ci.yml` | Job `e2e` fetches OpenCV and sets `PF_SCAN=1`. Job `pages` does the same for the build |

## 2. Flow

1. The person presses "Check with the built-in form" or chooses a file. The page limits the file (20 MB, 50 megapixels, 10 pages) and makes the picture at most 2,200 pixels on its longest side.
2. Step "Open the picture". A PDF is recognised by `%PDF-` at its start, and its first page is drawn with PDF.js. A photo is opened with `createImageBitmap`.
3. Step "Find the shapes". The page makes a hidden iframe with `sandbox="allow-scripts"` and waits for `ready`. It sends the pixels. The frame runs OpenCV, turns the picture by one degree and back (the cost of straightening), counts shapes, and answers `shapes` or `failed`. The page takes only messages from that frame and stops after 90 seconds.
4. Step "Read the text". tesseract.js runs in a worker with English data, all from `scan/`, with no cache.
5. Each step name is kept in `sessionStorage` under `pf-scan-check` while it runs, and removed at the end. When the page opens and the key is there, it says that the last check stopped during that step.
6. The canvas is made small at the end, so that Safari gives the memory back.

## 3. Served files under `scan/`

| File | Size |
|---|---|
| `opencv.js` | about 15.9 MB |
| three tesseract cores (`tesseract-core-lstm`, `-simd-lstm`, `-relaxedsimd-lstm`, each `.wasm.js`) | about 3.9 MB each |
| `eng.traineddata.gz` | about 3.0 MB |
| `worker.min.js` | about 0.1 MB |
| `frame.html`, `frame.js`, `licences.txt` | small |

Next to them, in `assets/`, are the PDF worker (about 1.3 MB) and the page script (about 0.47 MB). A visitor downloads about 24 MB before compression.

## 4. Policies

| Page | Policy |
|---|---|
| `index.html` | The strict policy of the device build (`deviceCsp`), unchanged |
| `scan-test.html` | `deviceCsp` with `'wasm-unsafe-eval'` added to `script-src` (`scanCsp`). Nothing else differs |
| `scan/frame.html` | `default-src 'none'; connect-src data:; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'`. OpenCV needs eval, so the frame is closed and has no network, no storage and no way to the page |

T-SCN-006 tests all three.

## 5. Build

Without `PF_SCAN=1` no scan page and no `scan/` folder are built. With it, run `node scripts/fetch-opencv.mjs` first. The plugin stops the build when `opencv.js` is not the reviewed file.
