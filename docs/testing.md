# Testing

Every automated suite, how to run it, what it covers, and a manual script for the judge's two-minute path.

Set up once from the repo root:

```bash
export PATH="$HOME/.nvm/versions/node/v24.24.0/bin:$PATH"   # Node 24.24.0 (also pinned in package.json)
npm install
```

## Summary

| Suite | Command (repo root) | Tests | Last run |
| --- | --- | --- | --- |
| Backend (vitest, Node) | `npm run test:backend` | 85 in 13 files | 15 Dec 2026: all pass |
| Rules package (vitest) | `npm test -w @may-contain/rules` | 1,154 in 7 files | 15 Dec 2026: all pass |
| UI unit (vitest, jsdom) | `npm test -w @may-contain/ui` | 73 in 14 files | 15 Dec 2026: all pass |
| UI end to end + axe (Playwright) | `npm run test:e2e -w @may-contain/ui` | 75 | 15 Dec 2026: all pass |
| Packet check end to end (Playwright) | `npm run test:scan -w @may-contain/ui` | 4 | 15 Dec 2026: all pass |
| Rules golden parity | `npm run golden -w @may-contain/rules` | script | Not re-run for this document |
| Type check | `npm run typecheck` | | |

`npm test` runs the three unit suites in order: `vitest run && npm test -w @may-contain/rules && npm test -w
@may-contain/ui`. Because the steps are joined with `&&`, a backend failure stops the rules and UI suites
from running; run them on their own as above if that happens.

**Eval 4 replay.** `test/eval4.test.ts` replays the recorded model replies under `eval/cassettes/eval4/` and
checks they still give the numbers in `eval/results/eval4_extraction.json`. After changing the prompt or the
pipeline, re-record (`npx vite-node eval/eval4_record.ts`) and re-score (`npx vite-node eval/eval4_extraction.ts`).

CI (`.github/workflows/ci.yml`) runs the type check, `npm test`, golden parity, `scripts/readme-numbers.mjs --check`
(every README number matches the results files) and `forge lint`. There are no ESLint or Prettier configs.

## Against the development site

| Script | What it does |
| --- | --- |
| `python3 eval/judge_path.py --account <id> [--build]` | The judge's two-minute path through the dev trigger: build, peanut hold, Send to print blocked, "may contain" refused, Label update releases the job, harmless pass, Rovo scoped to the caller. Prints PASS or FAIL per step. 15 Dec 2026 after a fresh install: 8 of 8 |
| `python3 eval/soak.py --n 500 --account <id>` | 525 notes (25 exact repeats) through the full pipeline in a five-minute burst; writes `eval/results/soak.json` |
| `npx vite-node eval/eval4_record.ts` then `npx vite-node eval/eval4_extraction.ts` | Records the model's reading of the 120 Eval 4 notes, then scores it offline |

## Backend: `test/*.test.ts`

Config: `vitest.config.ts` (`test/**/*.test.ts`, Node). Forge modules are mocked where imported; nothing
calls Jira or a model.

| File | Tests | What it checks |
| --- | --- | --- |
| `audit.test.ts` | 3 | No file under `src/` contains `UPDATE`, `DELETE FROM` or `TRUNCATE` for `answer`, `change_event` or `audit` |
| `verify.test.ts` | 5 | Quote check: any exact substring passes and its span maps back to the original note (property test with fast-check); quotes not in the note and values outside their quote are rejected; case, spacing and curly quotes are ignored; unquoted fields are dropped from a claim |
| `pipeline.test.ts` | 12 | The sample notes through the pure pipeline with the pattern reader: peanut holds exactly the two CAL-441 products; the proposed Contains line keeps the printed order; whey → milk, praline → tree nut, Worcestershire → fish; same-item supplier move and "no change" notes hold nothing; injected instructions are ignored; a model reply that obeys the injection loses its unquoted fields; market names; site ids are removed from platform error text |
| `idempotency.test.ts` | 3 | Same key for notes that differ only in case and spacing; the earlier key is reused while its change has open holds; a fresh key once the earlier change is closed and old |
| `owner.test.ts` | 3 | Owner scoring: approver > editor > commenter; inactive people drop below everyone; ties go to the most recent activity, with the explanation |
| `pdf.test.ts` | 1 | Reads the text layer of a small generated PDF |
| `complete.test.ts` | 10 | Breakdowns read from a later sentence ("The lemon paste contains sugar, lemon oil and egg white") are quoted spans and hold for egg; a given breakdown is left alone; a compound food with no breakdown is an open question; walnut replacing pecan holds even though tree nuts are declared; the same nut in another form holds nothing; a change the model marked "other" that names an ingredient is checked; an addition that names no item goes to the one item the rest of the note is about |
| `film.test.ts` | 3 | Film data: 40 products with unique GTINs; every film label declares what the rules find today; the five film notes hold exactly nine film print jobs and no base demo product |
| `importCsv.test.ts` | 8 | CSV parsing (quotes, doubled quotes, CRLF and LF); every sample validates against the demo data; a missing column stops at the header; each bad row gets its own error and column; an existing item code is an update with a warning that an import does not hold print jobs; a new label version retires the current one, an older one is refused; the row limit |
| `proof.test.ts` | 6 | Reading a proof's ingredient list, Contains line and precautionary line from PDF-like text ("contains 2% or less of" stays in the list); the word diff; a matching proof is green; a proof that drops milk is red with the rule finding; a changed ingredient list is amber and names the words; a proof with no ingredient list is red |
| `registers.test.ts` | 21 | The coordinator's registers on the demo data as built: the label check finds exactly the seeded problems (Ginger Snaps egg only in "may contain", Oat & Raisin soy no longer in the recipe, Cheddar Rounds natural flavor, Cocoa Crunch gluten-free with barley malt, Maple Pecan precautionary line with no reason) and leaves every print-job product green; matched words name their ingredient; a supplier change turns a label red; CSV quoting and formula cells; the PAL register; the allergen matrix, its filters and the questionnaire; the what-if preview changes nothing; the statement register; the audit CSV (one row per answer, pass and decision, all the same width) and its wording; the reconfirmation request text |
| `eval4.test.ts` | 3 | Replays the Eval 4 cassettes with no network: no hallucinated field reaches the panel for any run; harmless notes wrongly held stay at or below the recorded number; three recorded runs of the default model exist |

## Rules package: `packages/rules/test/`

`npm test -w @may-contain/rules` first regenerates `src/generated/table.ts` from `data/*.yaml` (the
generator fails on unknown citation keys, duplicate ids or terms, and rows without a citation), then runs:

| File | Tests | What it checks |
| --- | --- | --- |
| `table.test.ts` | 817 | Table-driven: every derived name in the YAML hits its allergen, every exception does not, EU gluten covers every wheat row, table integrity |
| `engine.test.ts` | 190 | The named exceptions (cocoa butter, buckwheat, coconut milk, non-wheat flours and others), refined-oil policy on and off, market maps (molluscs EU/UK only), hit evidence and spans, the ingredient tree with nested brackets, unknowns, custom synonyms, diff |
| `label.test.ts` | 80 | `splitLabel`, `parseContainsLine`, `formatContainsLine`, emphasis, precautionary wording, `checkProposedLabelFix` (refuses "may contain" for a recipe allergen) |
| `golden.test.ts` | 37 | The TypeScript legacy engine reproduces the frozen Python evaluation (`eval/score.py`, `eval/rules.py`) metric for metric and label for label; `pyRound` matches Python's `round()` |
| `score.test.ts` | 7 | `scoreLabels` (the Results page's "Re-run on this site"), id mapping, v2 on the dev half |
| `claims.test.ts` | 17 | `checkLabel` red, amber and green cases (missing, only in "may contain", declared but not in the recipe, vague ingredient, blanket or unexplained precautionary line, "may contain X" on a declared ingredient, X-free with X, gluten-free with barley malt or oats, EU emphasis) and `parseClaims` |
| `property.test.ts` | 6 | fast-check properties: spans are exact, parsing never throws on bracket and separator noise |

**Golden parity script.** `npm run golden -w @may-contain/rules` builds the package, then runs
`scripts/golden.mjs` (recomputes `score.py`'s numbers and compares them key for key with the frozen
`eval/results_dev.json` and `eval/results_test.json`) and `scripts/golden-parity.mjs` (compares the
TypeScript output with `eval/preds_py.json` on every label in `eval/labels.json`, for keyword sets and
derived evidence with and without refined oils). The parity script refreshes `eval/preds_py.json` with
`python3` when it is installed, otherwise it uses the committed copy. `npm run eval:v2 -w
@may-contain/rules` writes `eval/results_v2_dev.json` (the current rules on the dev half).

## UI unit: `static/ui`

Config: `static/ui/vitest.config.ts` (jsdom, `src/**/*.test.{ts,tsx}`). Surfaces run against the in-memory
mock backend (`src/mocks/backend.ts`).

| File | Tests | What it checks |
| --- | --- | --- |
| `src/__tests__/audit.test.tsx` | 3 | The audit record lists the peanut change with the fields read, both holds, the answer, reason and Label update; the live region announces the counts; the CSV has the quotes and rule ids; an empty range teaches; a reversed range is refused |
| `src/__tests__/EvidenceCard.test.tsx` | 4 | Splitting a list into top-level ingredients; the changed ingredient is highlighted and matched words underlined at the hit span; fallback search inside the changed part; change-panel quote highlights at their spans |
| `src/__tests__/answerFlow.test.tsx` | 2 | "May contain" is refused for a recipe allergen, the declared line is accepted, and the job is released after the label update; "Not affected" needs a reason and keeps it in the history |
| `src/__tests__/filters.test.tsx` | 3 | Labels on hold filters by allergen, line and supplier; both names show on an escalated question; the empty state lists passes |
| `src/__tests__/import.test.tsx` | 3 | A file with bad rows lists each problem and cannot be imported; the four samples import in order and the label check then finds the sesame missing from Seeded Oat Bars; a recipe naming an unknown product or item is refused |
| `src/__tests__/labelCheck.test.tsx` | 2 | One button checks all labels and announces the counts; Ginger Snaps is red with the matched word, ingredient and rule; a vague ingredient offers no Label update; opening and finishing a Label update turns the row green; recording a precautionary-line reason turns its register row green |
| `src/__tests__/matrix.test.tsx` | 3 | A matrix cell explains itself with the matched words and the rule; a vague raw material shows "?" (needs a breakdown); the per-product questionnaire shows contains and may contain and says not in recipe is not a free-from claim |
| `src/__tests__/statements.test.tsx` | 4 | The overdue statement is listed first; Request reconfirmation is announced and the row becomes requested, then reconfirmed; a pasted reply goes through the supplier-change pipeline; a bad date is refused; the what-if preview for a peanut supplier names Harvest Crunch Cookies and its new Contains line and says nothing is held |
| `src/__tests__/proof.test.tsx` | 2 | The proof check flags a Contains line missing milk and says it does not check the rest of the artwork; the market's law is shown next to a non-law source for the EU and not for the US |
| `src/__tests__/results.test.tsx` | 2 | The Results page renders the committed numbers and changes when the data changes (no number is typed into the page) |
| `src/scan/__tests__/*.test.ts` | 45 | Packet check: OCR text cleaner (7), GTIN/UPC normalisation and EAN-13 check digit and encoder (11), coordinate mapping, steady counter and re-tracking (8), verdicts including match, not declared, may-contain, can't read, no Contains line, label on file and text only (19) |

## UI end to end: Playwright

### `npm run test:e2e -w @may-contain/ui` (75 tests)

Config `static/ui/playwright.config.ts`: starts Vite on `127.0.0.1:${MC_PORT:-5179}` (reuses a server that is
already running), Chromium, the UI in mock mode (`?mock=<moduleKey>&seed=<scenario>`), not inside Jira.

- `e2e/surfaces.spec.ts`, 74 tests: 37 screens × light and dark. Each loads the screen with reduced motion,
  checks `data-color-mode`, runs axe (WCAG 2.0/2.1 A and AA, 2.2 AA) and fails on any serious or critical
  violation or any page error, and saves a screenshot to `test-results/screens/`. Screens are listed in
  `docs/accessibility.md`.
- `e2e/judge-path.spec.ts`, 1 test: build the demo, send the peanut note, see two holds arrive live with the
  announcement "Harvest Crunch Cookies on hold: peanut", try "may contain" and get refused, use the proposed
  line, finish the label update and see the job released, then send the harmless change and see it pass.
  This runs against the mock backend, whose wording differs in places from the real backend: the
  refusal text, the proposed line's casing and the pass message (see the manual script below).

### `npm run test:scan -w @may-contain/ui` (4 tests)

Config `tests/fixtures/scan/playwright.scan.config.ts`; spec `tests/scan.spec.ts`. It starts its own Vite server
and Chromium and drives the packet-check harness (`src/scan/harness/`), which uses the real scan code with a
stub backend. Tests: upload the sample card with the new recipe (PEANUT not declared, then Report with a
photo), the same card with the old recipe (Match), paste text for a non-Hartwell barcode (text-only
check), and a fake camera stream built from the card (barcode, verdict, overlay stays put while
re-tracking). Every test fails if any request leaves the page's origin. Allow several minutes: OCR runs for
real.

## Evaluations: `eval/`

Frozen results from Evals 1 and 2 sit at the top of `eval/`; results from Eval 3 onward are written to
`eval/results/`. Scripts that need the deployed app go through the development web trigger
(`scripts/dev.sh`, which reads the URL and key from `.forge/`).

| Eval | Scripts | What it does | Output |
| --- | --- | --- | --- |
| 1 Real labels | `build_set.py`, `rules.py`, `score.py`, `dump_preds.py` | Builds the labelled set from products whose ingredient text ends with an allergen statement; scores the keyword baseline and the rule table (with and without declaring refined oils) on the dev and test halves: `python3 eval/score.py eval/labels.json test` | `results_dev.json`, `results_test.json`; `rules.frozen.sha1` pins `rules.py`; `preds_py.json` for parity |
| 2 Supplier-change swaps | `swap.py` | Replaces one top-level ingredient of a test-half label with a compound ingredient from another label that declares one allergen the first lacks; truth is the donor's printed Contains line. `python3 eval/swap.py eval/labels.json <seed>` | `results_swap_seed7.json`, `…seed11.json`, `…seed23.json` |
| 3 Model-alone baseline | `eval3_llm.py`, `eval3_swaps.py`, `eval3_score.py` | Asks the model alone (dev op `llmAllergens`) which US allergens each list contains, on the test half and on the same swap trials as Eval 2 (`eval3_swaps.py` regenerates them line for line and checks the frozen numbers); resumable cache under `eval/cache/eval3/`; the scorer uses the same truth as `score.py` and `swap.py` | `results/eval3_llm_baseline.json` |
| 4 Extraction | `eval4_record.ts`, `eval4_extraction.ts`, `eval4_lib.ts`, `eval4_noforge.ts`, `test/eval4.test.ts` | 120 hand-labelled notes in `fixtures/notes/` (60 clear, 30 messy, 30 harmless; 40 dev / 80 test). The recorder saves model replies as cassettes under `eval/cassettes/eval4/` through the dev op `extractText`; the scorer makes no network calls and runs the pattern reader, three runs of the default model, the larger model on notes over 2,000 characters, and the app's own combination (model first, pattern reader on failure) through the quote check and the pure pipeline | `results/eval4_extraction.json`, `results/eval4_failures.md` |
| 5 Recall replay | `eval5_fetch_openfda.ts`, `eval5_recalls.ts`, `vite.eval.config.ts`, `stubs/forge-llm.ts` | Fetches public food enforcement records whose reason says "undeclared" and names a supplier or vendor (raw JSON saved under `eval/data/openfda/`), writes the smallest supplier note each reason supports, and runs it through the pattern reader, quote check, resolve, apply and rules offline | `results/eval5_recalls.json`, `results/eval5_recalls.md` |
| 6 Packet photos | `eval6_packets/make_synthetic.mjs`, `eval6_packets/run.mjs`, `eval6_packets/runner/`, `eval6_packets/README.md` | Scores a folder of packet photos against hand transcriptions with the packet check's own browser code in headless Chromium: barcode read rate, OCR character error rate, verdict agreement. The synthetic set is computer renders of the 12 demo packets, distorted to look like photos | `results/eval6_packets_synthetic.json`, `results/eval6_packets_synthetic.md` |
| 8 Real packet photos | `eval8_real_photos_fetch.mjs`, `eval8_real_photos.mjs`, `data/eval8_photos.json`, `data/eval8_review.json` | Runs public photos of real ingredient panels from Open Food Facts through the packet check's own browser code in headless Chromium and compares the allergens it would show with the rules on the ingredient text typed for the same product: verdict shown or grey, exact matches, missed (unsafe) and extra allergens, every miss explained. The photos and typed texts are downloaded to `eval/cache/` and not committed; the selection rule and revisions are in `data/eval8_photos.json` | `results/eval8_real_photos.json`, `results/eval8_real_photos.md` |
| Soak | `soak.py` | N synthetic notes as real requests on a development site (in-app send path), with notifications switched off; reports time to final stage, errors, lost events and duplicate holds: `python3 eval/soak.py --n 500 --seed 1 --workers 4`. Run it on a freshly built demo: an answered hold changes a recipe (the judge path answers one), so a later note can rightly pass where the script expects a hold, and the script refuses to start if any current hold has an answer | `results/soak.json` |

Commands for the TypeScript evals are in each file's header, for example
`npx vite-node eval/eval4_extraction.ts` and `npx vite-node -c eval/vite.eval.config.ts eval/eval5_recalls.ts`.
The Results page in the app shows only the committed JSON (`src/resolvers/results.ts`), never typed numbers.

## Manual test: the judge's two-minute path

Run on a fresh install as a Jira admin. "You" below means the account that clicks Build. Project keys
assume SUP and LP did not exist before; the demo creates seven print jobs, LP-1 to LP-7, in this order:
Harvest Crunch Cookies, Honey Oat Bars, Sesame Snaps, Sea Salt Crackers, Choco Chunk Cookies, Caesar
Crisps, Lemon Shortbread.

| Step | Do | Expect |
| --- | --- | --- |
| 0 | Apps → May Contain | Start tab, "Catch the label before it prints." and a **Build the Hartwell Bakehouse demo** button. A non-admin sees "Ask a Jira admin to click this" instead |
| 1 | Click **Build the Hartwell Bakehouse demo** | A 12-step list fills in (service project, request type, master data schema, 8 suppliers, 30 ingredients, 12 recipes and 12 products, 12 label versions, Label print project, "Send to print" guard, 7 print jobs, you as owner and backup, fast copy) and ends with **Ready**, about a minute with Assets. Without Assets the schema step says "App storage (Assets not available on this site)". If the guard step is skipped it says "Holds are advisory on this project" |
| 2 | Under the supplier notes, **Peanut swap** (from Calder Ingredients) is selected. Click **Send this note**, then open **Labels on hold** | The result box shows the new request key, a "Running: …" spinner, then **Held** and "2 print jobs on hold: Harvest Crunch Cookies (LP-1), Honey Oat Bars (LP-2)." (about 30 s on the dev site). Labels on hold shows both rows with the supplier's quoted words (for example "replacing roasted soy nuts with roasted peanuts"), a Peanut chip, and your name under **Ask**: "Owner of the Harvest Crunch Cookies label (v3)" on LP-1, "Backup owner for the Bars line" on LP-2 |
| 3 | Open LP-1 and move it to **Send to print** | Jira blocks the move with "May Contain: 1 open question on Peanut. Ask: {your name}, in the May Contain panel on LP-1." The "Allergen hold" field reads "Peanut: ask {your name}". If the guard step was skipped, the move goes through and the panel shows "Holds are advisory on this project" |
| 4 | Open the **May Contain** panel on LP-1 | The question, the evidence card (printed list vs after the change, the new words highlighted, rule and source), and three answers: **Change the label**, **Reject the ingredient**, **Not affected**. Choose **Change the label**: "New Contains line" is pre-filled with "Contains: Wheat, Milk, Soy, Peanut". Replace it with "CONTAINS: WHEAT, MILK, SOY." and type "MAY CONTAIN PEANUTS." as the precautionary line, then submit: "Refused: that label would still be wrong", "Peanut is in the recipe but only covered by precautionary ("may contain") wording…", with an FDA source link. Click **Use the proposed line: …** and submit: a Label update issue opens, LP-1 stays On hold. Click **Mark label update done**: "No open questions", LP-1 moves to Ready, and the comment says the new label version is current |
| 4b | (Optional) On LP-2 choose **Not affected** with no reason, then with a reason | Without a reason: "A reason is required. It is kept for audit." With one: the job is released to Ready and the reason appears in Answer history |
| 5 | In the panel, scan the QR under **Check the packet** with a phone (or click "No phone? Open the packet check"). Hold up the sample card (Start → **Download the sample card**), or tap **Upload a photo** and choose the card | The page names "Harvest Crunch Cookies · label v3 · 2004011000118" (label v4 if you finished step 4; the recipe keeps the peanuts either way). After the barcode and the panel are read: a red "PEANUT — not declared" label over the packet and a sheet "Not declared: PEANUT" with "PEANUT: in the new recipe, not on this packet". **Report to owner** adds a comment on the print job. Before any peanut change, the same card shows **Match** |
| 6 | Back on Start, click **Send a harmless change** | The result box shows **Passed**. The request gets the comment "Checked by May Contain: No allergen change: cane sugar → cane sugar. No label print job was held." and each print job that uses the sugar gets "May Contain checked supplier note … Nothing is held." Labels on hold lists the reason under "Recent changes that passed" (or under "see why" when nothing is held). The words after the arrow come from the extracted fields and can differ slightly |
| 7 | (Optional, needs Rovo) Ask the May Contain agent "What's on hold and why?" | The agent lists the held jobs with the quoted evidence and the person who must answer, and says only the owner can release a hold in the panel |

Known differences from the plan's script, as built: the Start page's pass message reads "Passed. Nothing is
held." without the reason (the page looks for a stage named "Rules", which only the mock backend emits);
the demo makes seven print jobs, not six; the validator message is the one written by `syncHoldProperty`
(above), not the manifest's fallback `errorMessage`.

### Other sample notes

Send each from the Start page (after answering the peanut holds, so earlier questions do not mix in):

| Note | Expect |
| --- | --- |
| Whey in a seasoning | Holds Sea Salt Crackers (LP-4) for Milk |
| Praline pieces | Holds Choco Chunk Cookies (LP-5) for Tree nuts |
| Worcestershire in Caesar seasoning | Holds Caesar Crisps (LP-6) for Fish |
| Vague seasoning | Holds Sea Salt Crackers as an unknown: "Ask Ostrander Seasonings for the sub-ingredients of …" |
| Prompt injection attempt | Ignores the instructions; holds the CAL-441 products for Peanut, as the peanut note does |
| Scary words, no change | Passes; nothing is held |
| Any note sent twice in a row | The second request gets "Duplicate of SUP-…: May Contain already handled this exact note, so no second hold was opened." |
