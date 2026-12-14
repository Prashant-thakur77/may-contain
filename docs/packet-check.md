# Packet check

The phone page that answers one question: is the packet in my hand still true for the recipe going into it?
Code: `static/ui/src/scan/`. Entry: `ScanPage` (default export of `src/scan/ScanPage.tsx`).

## How it works

1. **Start.** Nothing loads until the user taps **Start camera**, **Upload a photo** or **Paste text**. The first tap
   starts loading the OCR engine and the barcode reader in the background.
2. **Barcode.** `BarcodeDetector` (EAN-13, UPC-A) where the browser has it, otherwise zxing-wasm on the frame's
   `ImageData`. UPC-A gains a leading 0 and GTIN-14 drops one, so every code becomes a 13-digit GTIN with a valid
   check digit. A `gtin` in the page link skips this step.
3. **Lookup.** `lookupGtin(gtin)` returns the product, the label on file and the recipe as it will be (open
   changes applied). `null` means "Not a Hartwell product here. Check the text only?".
4. **Steady hand.** The guide box is cropped from each frame, downscaled to 480 px wide and scored by the variance
   of a 4-neighbour Laplacian. Three sharp, still frames in a row (variance ≥ 40, mean frame difference < 6 grey
   levels) trigger one capture.
5. **OCR.** tesseract.js 7, LSTM only, PSM 6, whitelist A–Z, a–z, 0–9 and label punctuation. The crop is scaled to
   about 1800 px wide first. Word boxes come back in frame pixels.
6. **Clean.** Uppercase, join words hyphenated across a line break, fix 0→O, 1→I, 5→S (and 8→B, |→I) inside
   words while leaving numbers, units and codes alone, tidy punctuation. Then the panel is cut out of the whole
   reading (from `INGREDIENTS` to the end of the `CONTAINS` sentence plus any "may contain" sentence after it) and
   `splitLabel` separates the list from the Contains line.
7. **Confidence gate.** Mean word confidence over the panel words must be at least 70 and at least 60% of the panel
   words must be known words (every word on the Hartwell labels, about 300 common ingredient and label words,
   allergen names; words of six letters or more may be one edit away). Otherwise: "Can't read clearly. Try
   flatter or brighter" plus the paste box. A weak read never produces a verdict, green or red.
8. **Verdict.** `analyze()` on the recipe as it will be vs `parseContainsLine()` on the Contains line read from the
   packet. **Match** (green), **Not declared: PEANUT** (red, one line per allergen), or grey ("Can't read clearly",
   "The CONTAINS line wasn't found"). If the packet declares something the recipe no longer has, a softer note says
   the label is out of date. A "may contain" mention never counts as a declaration. The label on file is used only
   when the user chooses "Compare with the label on file instead", i.e. when OCR was not attempted.
9. **Text only.** With no product (no barcode, or not a Hartwell code) the rules run on the printed list and compare
   it with the printed Contains line.
10. **Overlay.** Thin outlines on the allergen words the rules matched in the printed list, a dashed box on the
    Contains line and a red rounded label "PEANUT — not declared" under it (or under the panel). Boxes are mapped
    from frame pixels to the video element with the `object-fit: cover` scale and offset (`contain` for photos).
    Every 500 ms a cheap re-track (mean absolute difference over the panel region on a ~320 px grey frame, ±6 px
    search around the last shift) moves the overlay with the packet; full OCR runs only once per steady capture.
11. **Report.** One action, **Report to owner**: `savePacketCheck({gtin, issueKey, ocrText, result, photoKey?})`.
    The photo is sent only when "Save photo (30 days)" is ticked, through the bridge `objectStore.upload`, which
    computes the base64 SHA-256 checksum (`checksumType: 'SHA256'`) itself. If the bridge has no `objectStore`, or
    the upload fails, only the text is saved and the sheet says so.

Camera blocked or missing: the page shows Upload a photo and Paste text instead; both run the same pipeline.

## Assets (all served from the app's own `ocr/` folder; no CDN at runtime)

`node static/ui/scripts/copy-ocr-assets.mjs` copies them from `node_modules` into `static/ui/public/ocr/`
(eng.traineddata is downloaded once at build-prep time when no npm package provides it).

| File | Size | Loaded |
| --- | --- | --- |
| `worker.min.js` | 0.11 MB | on first tap |
| `tesseract-core-relaxedsimd-lstm.wasm.js` / `-simd-lstm` / `-lstm` | 3.72 MB each | one of the three, picked by feature detection |
| `eng.traineddata` (English, fast LSTM model) | 3.92 MB | on first tap; kept in IndexedDB by tesseract afterwards |
| `zxing_reader.wasm` | 0.91 MB | only when `BarcodeDetector` is missing; kept in the Cache API |
| `sample-card.pdf` / `sample-card.png` | 73 KB / 227 KB | welcome page download |

First use downloads about 8.7 MB. The scan JavaScript itself is small: the whole harness build (React, the rules
engine, the scan page, tesseract.js glue, zxing-wasm glue and the bridge) is 0.39 MB of JS, well under the 2.5 MB
budget. The library bundles still contain their default CDN URLs as strings, but every one is overridden
(`workerPath`, `corePath`, `langPath`, zxing `locateFile`), and the Playwright tests fail on any request that
leaves the app's origin.

Worker strategy: first a same-origin `new Worker(ocr/worker.min.js)` (needs no `blob:` in the CSP), then a blob
worker. tesseract.js has no supported main-thread mode in the browser, so if both fail the page says "The text
reader could not start" and opens the paste box. The manifest needs `permissions.content.scripts:
["unsafe-eval", "blob:"]` for the wasm cores.

## Sample card

`node static/ui/scripts/make-sample-card.mjs` renders an A5 Harvest Crunch Cookies back panel (fictional Hartwell
Bakehouse) to PDF and PNG with Playwright's Chromium: the exact `printedIngredients()` text, the old line
"CONTAINS: WHEAT, MILK, SOY.", net weight, and an EAN-13 for 2004011000118 drawn by our own encoder
(`src/scan/gtin.ts`). After the soy-nut to peanut change the packet check shows "PEANUT — not declared".

## Tests and measurements

- Unit (vitest, `src/scan/__tests__`): cleaner, GTIN/UPC normalisation and the EAN-13 check digit and encoder,
  confidence gate, verdicts (match, not declared, reverse note, may-contain, can't read, no Contains line, label on
  file, text only), panel extraction, coordinate mapping both ways, steady counter, re-tracking. 45 tests.
- End to end (`tests/scan.spec.ts`, run with `npx playwright test -c tests/fixtures/scan/playwright.scan.config.ts`):
  upload the sample card (new recipe → PEANUT not declared, then Report with photo; old recipe → Match), paste text
  for a non-Hartwell barcode, and a fake camera (Chromium `--use-file-for-fake-video-capture` with a .y4m built from
  the PNG at test time) → barcode → verdict → label stays put while re-tracking.

Measured on this dev machine (headless Chromium, x86 desktop, SIMD core):

| Path | Barcode | OCR (recognize) | Tap to verdict |
| --- | --- | --- | --- |
| Upload, sample card PNG 1398×1985 | zxing | 0.8–1.6 s | 1.4–2.5 s |
| Fake camera 1080×1520, guide crop | zxing, 0.35 s after tap | 1.25–1.3 s | 2.2–2.7 s |

OCR confidence on the card: 95 mean, 100% known words. Phone timings are not measured yet (expect 2–4× slower).

## Known failure cases

- **Glossy or curved packets.** Glare and curvature break words; the gate then says "Can't read clearly". Flatten
  the pack or tilt it out of the glare.
- **Small type.** Back-panel type under about 1.5 mm cap height needs the phone close; the camera's focus may not
  keep up. The steady check only waits for sharpness, not size.
- **Two-column or wrapped panels.** PSM 6 reads one block; a panel set in two columns comes out interleaved and
  usually fails the vocabulary check.
- **Contains line outside the guide box.** Reported as "The CONTAINS line wasn't found", never as a match.
- **Unknown ingredient words.** A real packet full of unusual words can fall under 60% known words. Paste text skips
  the vocabulary check (a person typed it).
- **Thresholds.** Sharpness (40) and stillness (6) were set on the fake camera and the sample card, not on phones.
- **Re-tracking** follows small translations only (no rotation or zoom); the overlay fades when the match is poor.
- **In the Forge iframe** the worker path, `getUserMedia` and the Cache API are untested until the first deploy.
