# Test plan

Every automated suite, every script that runs against a development site, every evaluation, and the
manual tests for the two-minute path. Each entry gives its **objective**, **how to run** it, the
**expected result** and the **pass criteria**.

How the pipeline these tests exercise makes its decisions is in [how-it-decides.md](how-it-decides.md);
the rule tables and their tests are specified in [rules-format.md](rules-format.md).

## Contents

- [Set up](#set-up)
- [Summary](#summary)
- [Automated suites](#automated-suites)
  - [A1. Backend unit tests](#a1-backend-unit-tests)
  - [A2. Rules package tests](#a2-rules-package-tests)
  - [A3. Rules golden parity](#a3-rules-golden-parity)
  - [A4. UI unit tests](#a4-ui-unit-tests)
  - [A5. UI end to end with axe](#a5-ui-end-to-end-with-axe)
  - [A6. Packet check end to end](#a6-packet-check-end-to-end)
  - [A7. Type check](#a7-type-check)
  - [A8. Published numbers check](#a8-published-numbers-check)
  - [CI](#ci)
- [Against the development site](#against-the-development-site)
  - [D1. Demo path script](#d1-demo-path-script)
  - [D2. Soak](#d2-soak)
  - [D3. Eval 4 recording](#d3-eval-4-recording)
- [Evaluations](#evaluations)
- [Manual tests](#manual-tests)
  - [M1. The two-minute path](#m1-the-two-minute-path)
  - [M2. Other sample notes](#m2-other-sample-notes)

## Set up

Set up once from the repo root:

```bash
export PATH="$HOME/.nvm/versions/node/v24.24.0/bin:$PATH"   # Node 24.24.0 (also pinned in package.json)
npm install
```

## Summary

| ID | Suite | Command (repo root) | Tests | Last run |
| --- | --- | --- | --- | --- |
| A1 | Backend (vitest, Node) | `npm run test:backend` | 279 in 32 files | 21 Dec 2026: all pass |
| A2 | Rules package (vitest) | `npm test -w @may-contain/rules` | 1,379 in 8 files | 20 Dec 2026: all pass |
| A3 | Rules golden parity | `npm run golden -w @may-contain/rules` | script | 17 Dec 2026: exact match, 0 of 2,645 labels differ |
| A4 | UI unit (vitest, jsdom) | `npm test -w @may-contain/ui` | 135 in 20 files | 20 Dec 2026: all pass |
| A5 | UI end to end + axe (Playwright) | `npm run test:e2e -w @may-contain/ui` | 127 | 20 Dec 2026: all pass |
| A6 | Packet check end to end (Playwright) | `npm run test:scan -w @may-contain/ui` | 4 | 20 Dec 2026: all pass |
| A9 | Command line and local MCP server (vitest) | `npm test -w packages/cli` | 19 in 2 files | 20 Dec 2026: all pass |
| A7 | Type check | `npm run typecheck` | | |
| A8 | Published numbers | `node scripts/readme-numbers.mjs --check` | script | 17 Dec 2026: match |

The counts for A1, A2 and A4 were taken from vitest's JSON reporter on 15 December 2026; the A5 and A6
counts are from the same day's run. All of them were counted again on 17 and 20 December.

`npm test` runs the three unit suites in order: `vitest run && npm test -w @may-contain/rules && npm test -w
@may-contain/ui`. Because the steps are joined with `&&`, a backend failure stops the rules and UI suites
from running; run them on their own as above if that happens.

## Automated suites

### A1. Backend unit tests

**Objective.** Check the backend's pure logic without Jira, SQL or a model: the quote check, the pipeline
on the sample notes, idempotency, owner scoring, registers, import and the insert-only rule.

**How to run.** `npm run test:backend` (or `npx vitest run test/pipeline.test.ts` for one file).
Config: `vitest.config.ts` (`test/**/*.test.ts`, Node). Forge modules are mocked where imported; nothing
calls Jira or a model.

**Expected result.** vitest reports 279 tests in 32 files, all passing, and exits 0.

**Pass criteria.** Every test passes. A test that is skipped or deleted to make the run green is a
failure of this plan.

| File | Tests | What it checks |
| --- | --- | --- |
| `audit.test.ts` | 3 | No file under `src/` contains `UPDATE`, `DELETE FROM` or `TRUNCATE` for `answer`, `change_event` or `audit` |
| `verify.test.ts` | 5 | Quote check: any exact substring passes and its span maps back to the original note (property test with fast-check); quotes not in the note and values outside their quote are rejected; case, spacing and curly quotes are ignored; unquoted fields are dropped from a claim |
| `pipeline.test.ts` | 25 | The sample notes through the pure pipeline with the pattern reader: peanut holds exactly the two CAL-441 products; the proposed Contains line keeps the printed order; whey → milk, praline → tree nut, Worcestershire → fish; same-item supplier move and "no change" notes hold nothing; injected instructions are ignored; a model reply that obeys the injection loses its unquoted fields; a bracketed breakdown in an ingredient name reaches the rules; market names; site ids are removed from platform error text; a change kind from the model is normalised, and an unlisted kind is read as "other" instead of failing the whole reading; the proposed fix per market (an emphasised ingredient list for EU and UK, a Contains line for US, CA and ANZ) |
| `idempotency.test.ts` | 5 | Same key for notes that differ only in case and spacing; the earlier key is reused while its change has open holds; a fresh key once the earlier change is closed and old |
| `owner.test.ts` | 3 | Owner scoring: approver > editor > commenter; inactive people drop below everyone; ties go to the most recent activity, with the explanation |
| `pdf.test.ts` | 1 | Reads the text layer of a small generated PDF |
| `complete.test.ts` | 10 | Breakdowns read from a later sentence ("The lemon paste contains sugar, lemon oil and egg white") are quoted spans and hold for egg; a given breakdown is left alone; a compound food with no breakdown is an open question; walnut replacing pecan holds even though tree nuts are declared; the same nut in another form holds nothing; a change the model marked "other" that names an ingredient is checked; an addition that names no item goes to the one item the rest of the note is about |
| `film.test.ts` | 3 | Film data: 40 products with unique GTINs; every film label declares what the rules find today; the five film notes hold exactly nine film print jobs and no base demo product |
| `importCsv.test.ts` | 16 | CSV parsing (quotes, doubled quotes, CRLF and LF); every sample validates against the demo data; a missing column stops at the header; each bad row gets its own error and column; an existing item code is an update with a warning that an import does not hold print jobs; a new label version retires the current one, an older one is refused; the row limit; every template has a sample whose header lists exactly its columns; print jobs: a job is created for a product with a current label and an existing one is linked, unknown products, keys from other projects, bad keys and repeats are refused, the Label print project and a current label are needed, at most 25 rows because each is a Jira work item |
| `importDocs.test.ts` | 2 | `docs/import-formats.md` lists every column with the help text the app shows, and ships a template and a sample for each file that match the app |
| `demoRows.test.ts` | 3 | Removing the demo scopes every master-data delete to rows that were not imported; keeping the projects deletes only demo jobs and the demo requests; every id an import writes carries the import marker |
| `keys.test.ts` | 5 | Demo project keys: SUP and LP on an empty site; a key held by a project in the trash is taken; the next pair when a project the app did not make has the key; a pair whose projects the app made for the demo is kept; a message when every pair is taken |
| `proof.test.ts` | 6 | Reading a proof's ingredient list, Contains line and precautionary line from PDF-like text ("contains 2% or less of" stays in the list); the word diff; a matching proof is green; a proof that drops milk is red with the rule finding; a changed ingredient list is amber and names the words; a proof with no ingredient list is red |
| `registers.test.ts` | 22 | The coordinator's registers on the demo data as built: the label check finds exactly the seeded problems (Ginger Snaps egg only in "may contain", Oat & Raisin soy no longer in the recipe, Cheddar Rounds natural flavor, Cocoa Crunch gluten-free with barley malt, Maple Pecan precautionary line with no reason) and leaves every print-job product green; matched words name their ingredient; a supplier change turns a label red; CSV quoting and formula cells; the PAL register; the allergen matrix, its filters and the questionnaire; the what-if preview changes nothing; the statement register; the audit CSV (one row per answer, pass and decision, all the same width) and its wording; the reconfirmation request text |
| `recallWatch.test.ts` | 9 | Recall matching: a recall that names the supplier, with the products that use the ingredient; the same kind of ingredient only when the recall's allergen is not on the statement; recalls with no allergen in the rule table and short one-word supplier names are ignored; only the product name is read, not the ingredient list in the description; compound products that only start with the ingredient do not match; every significant word of the ingredient name is needed; an openFDA record becomes the kept fields and a careful request line; openFDA is asked for a 90-day window and nothing about the site; a pasted recall notice from any sender is checked |
| `recallAction.test.ts` | 8 | The Rovo ingredient check reads a whole pasted panel and a bare list; the Rovo recall check matches pasted text and creates nothing; a notice that is too short returns the error message; with no text it checks the shipped snapshot |
| `answers.test.ts` | 28 | Label fixes by market: EU and UK accept an ingredient list with every new allergen emphasised (and an older hold with no stored list), refuse an unemphasised list or "may contain" only, and finishing the update stores the plain list with no Contains line; US, CA and ANZ accept and refuse Contains lines as before; custom synonyms count in the fix check for US and EU |
| `process.test.ts` | 18 | A product with no current label is reported ("… has no current label on file"), the change is `needs_input` and no pass comment is written; held and unlabelled products together; the owner falls back to the default backup, then to the admin who set up the app, then to nobody, and the hold is still created each time |
| `removeDemo.test.ts` | 5 | Remove demo is refused, with nothing deleted, when there are imported rows or print jobs the demo did not create, and the message points to "Keep the projects, remove the demo data"; it runs as before when there are none |
| `catchup.test.ts` | 13 | A print job that comes after the supplier change is held with the same question, once; a newer label or a person's decision settles it, a printed job is left alone; a job made by hand is linked by the product its text names, or waits for a person to choose; deleting a print job or a Label update closes or re-opens its questions |
| `gate.test.ts` | 8 | A changed hold property is put back and recorded; a job that was never checked is picked up; the validator blocks a job with no property; a change whose worker died becomes an error; which end states of a Label update count as done; no value is kept from one site to the next |
| `noteText.test.ts` | 5 | Words of a Word file and cells of an Excel sheet; a file that is not what its name says; scans, photos and unknown files are listed as not read; signature logos are left out; a cut note says so |
| `inventory.test.ts` | 14 | Which imported items can be removed and why not; the label check reads the recipe as it will be after an open change; finding the product a print job names |
| `setupResume.test.ts` | 11 | Setting up the Label print project while Jira returns temporary errors at each step: it carries on, can be run again after a failure, leaves an earlier install's schemes alone and never repeats a refused call |
| `goodsIn.test.ts` | 9 | A delivered bag against the statement on file: the item is found by its code; a new allergen, a vague part, a different list and a match each get their own verdict; a label that was already wrong is reported apart from the bag's news; the words quoted to the pipeline are the bag's own |
| `linePlan.test.ts` | 8 | Run order: a clean only when something left behind is not in the next product; the fewest cleans equals the best of every possible order on 400 random days; the neighbours an allergen on hold is new to, also after another answer has updated the shared ingredient |
| `rovoRegisters.test.ts` | 5 | The Rovo label check and statement review on the demo data: counts match the register, red before amber with a rule and source on each finding, one product or item code on request, coordinators only |
| `requestType.test.ts` | 4 | The supplier-note request type: created and owned when Jira allows, "Emailed request" used and never deleted when Jira refuses, a skipped build repaired on the first send |
| `jiraOrUser.test.ts` | 5 | Service desk calls: the app first, then the person who clicked only on a 403; a background job keeps the app's refusal; other errors are never retried as the user |
| `rovoWrite.test.ts` | 7 | The Rovo actions that write: a note is filed word for word as the person in chat, and nothing is filed for someone who cannot see the Label print project; a bag names the allergen nobody announced, asks which item when the text does not say, and opens a change only when asked; a drill finds the ingredient by code or name and the allergen by any market's name |
| `drill.test.ts` | 10 | Hold drill: which labels a made-up change touches; marking; one drill at a time; only the person asked can answer, once; no print job is touched; the open drill does not give the answer away; labels whose owner has left are listed first |
| `eval4.test.ts` | 3 | Replays the Eval 4 cassettes with no network: no hallucinated field reaches the panel for any run; harmless notes wrongly held stay at or below the recorded number; three recorded runs of the default model exist |

**Eval 4 replay.** `test/eval4.test.ts` replays the recorded model replies under `eval/cassettes/eval4/` and
checks they still give the numbers in `eval/results/eval4_extraction.json`. After changing the prompt or the
pipeline, re-record (`npx vite-node eval/eval4_record.ts`) and re-score (`npx vite-node eval/eval4_extraction.ts`).

### A2. Rules package tests

**Objective.** Check the allergen rule tables and the engine: every name hits, every exception does not,
the markets, the refined-oil policy, the tree parser, unknowns, Contains lines, the "may contain" refusal,
and parity with the frozen evaluation.

**How to run.** `npm test -w @may-contain/rules`. It first regenerates `src/generated/table.ts` from
`data/*.yaml` (the generator fails on unknown citation keys, duplicate ids or terms, and rows without a
citation), then runs vitest.

**Expected result.** The generator prints one `gen-table:` line with the allergen, row and unknown-row
counts and the table version; vitest reports 1,379 tests in 8 files, all passing.

**Pass criteria.** The generator exits 0 and every test passes. A generator error is a failure even if
an older `table.ts` would let the tests pass.

| File | Tests | What it checks |
| --- | --- | --- |
| `table.test.ts` | 925 | Table-driven: every derived name in the YAML hits its allergen, every exception does not, EU gluten covers every wheat row, table integrity |
| `engine.test.ts` | 190 | The named exceptions (cocoa butter, buckwheat, coconut milk, non-wheat flours and others), refined-oil policy on and off, market maps (molluscs EU/UK only), hit evidence and spans, the ingredient tree with nested brackets, unknowns, custom synonyms, diff |
| `label.test.ts` | 157 | `splitLabel` (37), a "may contain" sentence joined to the list by a comma, split off without swallowing real declarations (11), `parseContainsLine` (31), precautionary wording (13), `checkProposedLabelFix` (8, refuses "may contain" for a recipe allergen), the same with an emphasised EU or UK ingredient list (9) and unchanged for US, CA and ANZ (3), emphasis in the ingredient list (4), `formatContainsLine` (7), `emphasize` (3), possible ingredients and free-from sentences (11), `checkPanel` on a pasted panel (4) |
| `golden.test.ts` | 37 | The TypeScript legacy engine reproduces the frozen Python evaluation (`eval/score.py`, `eval/rules.py`) metric for metric and label for label; `pyRound` matches Python's `round()` |
| `score.test.ts` | 7 | `scoreLabels` (the Results page's "Re-run on this site"), id mapping, v2 on the dev half |
| `claims.test.ts` | 20 | `checkLabel` red, amber and green cases (missing, only in "may contain", declared but not in the recipe, vague ingredient, blanket or unexplained precautionary line, "may contain X" on a declared ingredient, X-free with X, gluten-free with barley malt or oats, EU emphasis) and `parseClaims` |
| `species.test.ts` | 37 | Species named where a market asks for them (tree nuts, fish, crustaceans, gluten cereals), a recipe joined from separate ingredients, and words the tables used to miss |
| `property.test.ts` | 6 | fast-check properties: spans are exact, parsing never throws on bracket and separator noise |

### A3. Rules golden parity

**Objective.** Prove that the published real-label numbers still come from the frozen rules: the
TypeScript port reproduces `eval/score.py`'s results and `eval/rules.py`'s output on every label.

**How to run.** `npm run golden -w @may-contain/rules` builds the package, then runs
`scripts/golden.mjs` (recomputes `score.py`'s numbers and compares them key for key with the frozen
`eval/results_dev.json` and `eval/results_test.json`) and `scripts/golden-parity.mjs` (compares the
TypeScript output with `eval/preds_py.json` on every label in `eval/labels.json`, for keyword sets and
derived evidence with and without refined oils). The parity script refreshes `eval/preds_py.json` with
`python3` when it is installed, otherwise it uses the committed copy. `npm run eval:v2 -w
@may-contain/rules` writes `eval/results_v2_dev.json` (the current rules on the dev half).

**Expected result.** Both scripts finish with no differences and exit 0.

**Pass criteria.** Zero metric differences and zero per-label differences. A difference means
`src/legacy.ts`, the scoring code or an eval file changed; the YAML tables cannot cause one. The frozen
hash process is in [rules-format.md](rules-format.md#two-rule-sets-the-yaml-tables-and-the-frozen-evaluation-rules).

### A4. UI unit tests

**Objective.** Check the app's screens and the packet check's pure code against the in-memory mock
backend, with no Jira.

**How to run.** `npm test -w @may-contain/ui`. Config: `static/ui/vitest.config.ts` (jsdom,
`src/**/*.test.{ts,tsx}`). Surfaces run against the in-memory mock backend (`src/mocks/backend.ts`).

**Expected result.** 135 tests in 20 files, all passing.

**Pass criteria.** Every test passes.

| File | Tests | What it checks |
| --- | --- | --- |
| `src/__tests__/audit.test.tsx` | 3 | The audit record lists the peanut change with the fields read, both holds, the answer, reason and Label update; the live region announces the counts; the CSV has the quotes and rule ids; an empty range teaches; a reversed range is refused |
| `src/__tests__/EvidenceCard.test.tsx` | 4 | Splitting a list into top-level ingredients; the changed ingredient is highlighted and matched words underlined at the hit span; fallback search inside the changed part; change-panel quote highlights at their spans |
| `src/__tests__/answerFlow.test.tsx` | 2 | "May contain" is refused for a recipe allergen, the declared line is accepted, and the job is released after the label update; "Not affected" needs a reason and keeps it in the history |
| `src/__tests__/filters.test.tsx` | 3 | Labels on hold filters by allergen, line and supplier; both names show on an escalated question; the empty state lists passes |
| `src/__tests__/import.test.tsx` | 3 | A file with bad rows lists each problem and cannot be imported; the four samples import in order and the label check then finds the sesame missing from Seeded Oat Bars; a recipe naming an unknown product or item is refused |
| `src/__tests__/labelCheck.test.tsx` | 2 | One button checks all labels and announces the counts; Ginger Snaps is red with the matched word, ingredient and rule; a vague ingredient offers no Label update; opening and finishing a Label update turns the row green; recording a precautionary-line reason turns its register row green |
| `src/__tests__/marketFixes.test.tsx` | 7 | EU answer panel: the proposed list is editable with an emphasis preview and is accepted; an unemphasised list is refused; "No owner found: set a backup in Settings" with its link on the answer panel and on Labels on hold; the change panel lists a product with no current label and does not show it as passed |
| `src/__tests__/matrix.test.tsx` | 3 | A matrix cell explains itself with the matched words and the rule; a vague raw material shows "?" (needs a breakdown); the per-product questionnaire shows contains and may contain and says not in recipe is not a free-from claim |
| `src/__tests__/statements.test.tsx` | 6 | The overdue statement is listed first; Request reconfirmation is announced and the row becomes requested, then reconfirmed; a pasted reply goes through the supplier-change pipeline; the recall watch shows what it checked, no match for the demo, and the recent recalls; a pasted recall notice is checked and the named supplier is asked to reconfirm; a bad date is refused; the what-if preview for a peanut supplier names Harvest Crunch Cookies and its new Contains line and says nothing is held |
| `src/__tests__/proof.test.tsx` | 2 | The proof check flags a Contains line missing milk and says it does not check the rest of the artwork; the market's law is shown next to a non-law source for the EU and not for the US |
| `src/__tests__/goodsIn.test.tsx` | 4 | Goods in: the item is found by its code, the allergen nobody announced is named and the change opens once; a match opens nothing |
| `src/__tests__/linePlan.test.tsx` | 2 | Line plan: the fewest cleans first, the count of any other order, recording a plan; the neighbours when an allergen is new to a line |
| `src/__tests__/drill.test.tsx` | 2 | Hold drill: start, answer, the result and the history; closing one nobody answered; who each label reaches |
| `src/__tests__/results.test.tsx` | 2 | The Results page renders the committed numbers and changes when the data changes (no number is typed into the page) |
| `src/scan/__tests__/*.test.ts` | 90 | Packet check: OCR text cleaner (7), GTIN/UPC normalisation and EAN-13 check digit and encoder (11), coordinate mapping, steady counter and re-tracking (8), verdicts including match, not declared, may-contain, can't read, no Contains line, label on file and text only (19), failure shapes from real photos: partial reads and skipped lines, punctuation slips, split headings, joined words, lost letters, several lists, vocabulary, second-read preprocessing (30), finding the panel in a photo: evening out the light, dark packs, headings, columns, tilt and sideways packs (15) |

### A5. UI end to end with axe

**Objective.** Load every screen in a real browser, in light and dark, and check accessibility and the
two-minute path end to end against the mock backend.

**How to run.** `npm run test:e2e -w @may-contain/ui` (127 tests). Config `static/ui/playwright.config.ts`:
starts Vite on `127.0.0.1:${MC_PORT:-5179}` (reuses a server that is already running), Chromium, the UI in
mock mode (`?mock=<moduleKey>&seed=<scenario>`), not inside Jira.

- `e2e/surfaces.spec.ts`, 112 tests: 56 screens × light and dark. Each loads the screen with reduced motion,
  checks `data-color-mode`, runs axe (WCAG 2.0/2.1 A and AA, 2.2 AA) and fails on any serious or critical
  violation or any page error, and saves a screenshot to `test-results/screens/`. Screens are listed in
  `docs/accessibility.md`.
- `e2e/demo-path.spec.ts`, 1 test: build the demo, send the peanut note, see two holds arrive live with the
  announcement "Harvest Crunch Cookies on hold: peanut", try "may contain" and get refused, use the proposed
  line, finish the label update and see the job released, then send the harmless change and see it pass.
  This runs against the mock backend, whose wording differs in places from the real backend: the
  refusal text, the proposed line's casing and the pass message (see the manual script below).
- `e2e/own-data.spec.ts`, 4 tests: set up with your own data and import every file from the checklist; a
  print-job import is refused before the Label print project exists; a demo site keeps its projects and drops
  the demo data; Settings lists lines from the products and picks a backup by name.
- `e2e/latejobs.spec.ts`, 3 tests: choosing the product of a print job made by hand asks its open question at once;
  "Not affected" says whether later jobs are covered; removing one imported item is refused while a recipe needs it.
- `e2e/goods-in.spec.ts`, 1 test: the sample bag photo is read in the browser, the new allergen is named, and opening
  the change holds the print job.
- `e2e/fixes.spec.ts`, 6 tests: on EU and UK sites the label fix is the emphasised ingredient list and goes
  through; a US site keeps the Contains line; "No owner found" on the answer panel and Labels on hold with a
  link to Settings; a product with no current label is listed as not checked; Remove demo is refused on a demo
  site with imported data, and Keep the projects still works.

**Expected result.** 127 passed; a screenshot per screen and mode under `test-results/screens/`.

**Pass criteria.** No failed test, which means no serious or critical axe violation and no page error on
any of the 112 screen runs, every step of the demo path spec reached, and every fixes, late-jobs and own-data spec passing.

### A6. Packet check end to end

**Objective.** Drive the real packet-check code in a browser with a stub backend, including a fake
camera, and prove nothing leaves the page.

**How to run.** `npm run test:scan -w @may-contain/ui` (4 tests). Config
`tests/fixtures/scan/playwright.scan.config.ts`; spec `tests/scan.spec.ts`. It starts its own Vite server
and Chromium and drives the packet-check harness (`src/scan/harness/`), which uses the real scan code with a
stub backend. Allow several minutes: OCR runs for real.

**Expected result.** Four passing tests: upload the sample card with the new recipe (PEANUT not declared,
then Report with a photo), the same card with the old recipe (Match), paste text for a non-Hartwell
barcode (text-only check), and a fake camera stream built from the card (barcode, verdict, overlay stays
put while re-tracking).

**Pass criteria.** All four pass. Every test fails if any request leaves the page's origin.

### A7. Type check

**Objective.** Catch type errors in the backend and the UI.

**How to run.** `npm run typecheck` (the backend, `tsc --noEmit -p .`). CI also type-checks the UI with
`cd static/ui && npx tsc --noEmit -p .`.

**Expected result and pass criteria.** No output and exit 0.

### A8. Published numbers check

**Objective.** Make sure no published evaluation number was typed by hand or left stale.

**How to run.** `node scripts/readme-numbers.mjs --check`. It reads every `n:` marker in `README.md`,
`docs/submission.md` and `docs/how-it-decides.md` and compares the text inside with the value
`scripts/numbers.mjs` computes from the committed results. Without `--check` it rewrites the values.

**Expected result.** "README, submission and decision-doc numbers match the results files".

**Pass criteria.** Exit 0. An unknown key or a stale value exits 1.

### CI

CI (`.github/workflows/ci.yml`) runs the type check, `npm test`, golden parity, `scripts/readme-numbers.mjs --check`
(every README number matches the results files) and `forge lint`. There are no ESLint or Prettier configs.

## Against the development site

These need a deployed development install and go through the development web trigger (`scripts/dev.sh`,
which reads the URL and key from `.forge/`).

### D1. Demo path script

**Objective.** Run the two-minute path on a real site, through the same backend as the UI.

**How to run.** `python3 eval/demo_path.py --account <id> [--build]`

**Expected result.** The two-minute path through the dev trigger: build, peanut hold, Send to print
blocked, "may contain" refused, Label update releases the job, harmless pass, Rovo scoped to the caller.
Prints PASS or FAIL per step. 15 Dec 2026 after a fresh build: 9 of 9.

**Pass criteria.** Every step prints PASS.

### D1b. Print gate script

**Objective.** Show on a real site that the print gate stays true when people work around the app, and that
Word and Excel specifications are read.

**How to run.** `python3 eval/live_gate.py` with the demo built (needs `python-docx` and `openpyxl`, so the test
files do not come from our own code).

**Expected result.** A job nobody checked cannot be sent to print; a job made by hand is picked up; a changed hold
property is put back; a Word and an Excel specification are read and held; an unreadable file leaves the request
waiting for a person. 15 Dec 2026: 7 of 7.

**Pass criteria.** Every step prints PASS.

### D2. Soak

**Objective.** Show that a burst of notes is processed once each, with no lost events, no errors and no
duplicate holds, and measure time to the final stage.

**How to run.** `python3 eval/soak.py --n 500 --account <id>` (the full form is `python3 eval/soak.py --n 500
--seed 1 --workers 4`). Run it on a freshly built demo: an answered hold changes a recipe (the demo path
answers one), so a later note can rightly pass where the script expects a hold, and the script refuses to
start if any current hold has an answer.

**Expected result.** 525 notes (25 exact repeats) through the full pipeline in a five-minute burst; writes
`eval/results/soak.json` with outcomes, time from send to the final stage, errors, lost events, duplicate
holds and how many notes the pattern reader read.

**Pass criteria.** Zero errors, zero lost, zero duplicate holds, zero notes processed twice and zero
wrong outcomes in `soak.json`. The timings are measurements, not pass criteria.

### D3. Eval 4 recording

**Objective.** Record the model's reading of the Eval 4 notes so the scorer and `test/eval4.test.ts` can
run offline.

**How to run.** `npx vite-node eval/eval4_record.ts` then `npx vite-node eval/eval4_extraction.ts`.

**Expected result.** Records the model's reading of the 120 Eval 4 notes as cassettes under
`eval/cassettes/eval4/`, then scores it offline into `eval/results/eval4_extraction.json` and
`eval/results/eval4_failures.md`.

**Pass criteria.** The scorer finishes; then `npm run test:backend` still passes (A1, `eval4.test.ts`).

## Evaluations

Frozen results from Evals 1 and 2 sit at the top of `eval/`; results from Eval 3 onward are written to
`eval/results/`. Scripts that need the deployed app go through the development web trigger
(`scripts/dev.sh`, which reads the URL and key from `.forge/`).

**Objective.** Measure the app's decisions against outside truth: printed Contains lines on real labels,
hand-labelled notes, public recall records and packet photos.

**Pass criteria.** An evaluation has no pass mark; its result is what it is and is published through
`scripts/numbers.mjs` (A8). Two reproducibility checks do pass or fail: the golden parity (A3) and
`eval/ablation.py`, which stops unless `eval/rules.py` matches `eval/rules.frozen.sha1` and its full
variant reproduces the committed Eval 1 and 2 results exactly.

| Eval | Scripts | What it does | Output |
| --- | --- | --- | --- |
| 1 Real labels | `build_set.py`, `rules.py`, `score.py`, `dump_preds.py` | Builds the labelled set from products whose ingredient text ends with an allergen statement; scores the keyword baseline and the rule table (with and without declaring refined oils) on the dev and test halves: `python3 eval/score.py eval/labels.json test` | `results_dev.json`, `results_test.json`; `rules.frozen.sha1` pins `rules.py`; `preds_py.json` for parity |
| 2 Supplier-change swaps | `swap.py` | Replaces one top-level ingredient of a test-half label with a compound ingredient from another label that declares one allergen the first lacks; truth is the donor's printed Contains line. `python3 eval/swap.py eval/labels.json <seed>` | `results_swap_seed7.json`, `…seed11.json`, `…seed23.json` |
| Ablation | `ablation.py` | Switches off one named part of the frozen rules at a time (hidden names, exceptions, the refined-oil exemption, word boundaries) and reruns Evals 1 and 2: `python3 eval/ablation.py` | `results/ablation.json`, `results/ablation.md` |
| 3 Model-alone baseline | `eval3_llm.py`, `eval3_swaps.py`, `eval3_score.py` | Asks the model alone (dev op `llmAllergens`) which US allergens each list contains, on the test half and on the same swap trials as Eval 2 (`eval3_swaps.py` regenerates them line for line and checks the frozen numbers); resumable cache under `eval/cache/eval3/`; the scorer uses the same truth as `score.py` and `swap.py` | `results/eval3_llm_baseline.json` |
| 4 Extraction | `eval4_record.ts`, `eval4_extraction.ts`, `eval4_lib.ts`, `eval4_noforge.ts`, `test/eval4.test.ts` | 120 hand-labelled notes in `fixtures/notes/` (60 clear, 30 messy, 30 harmless; 40 dev / 80 test). The recorder saves model replies as cassettes under `eval/cassettes/eval4/` through the dev op `extractText`; the scorer makes no network calls and runs the pattern reader, three runs of the default model, the larger model on notes over 2,000 characters, and the app's own combination (model first, pattern reader on failure) through the quote check and the pure pipeline | `results/eval4_extraction.json`, `results/eval4_failures.md` |
| 5 Recall replay | `eval5_fetch_openfda.ts`, `eval5_recalls.ts`, `vite.eval.config.ts`, `stubs/forge-llm.ts` | Fetches public food enforcement records whose reason says "undeclared" and names a supplier or vendor (raw JSON saved under `eval/data/openfda/`), writes the smallest supplier note each reason supports, and runs it through the pattern reader, quote check, resolve, apply and rules offline | `results/eval5_recalls.json`, `results/eval5_recalls.md` |
| 6 Packet photos | `eval6_packets/make_synthetic.mjs`, `eval6_packets/run.mjs`, `eval6_packets/runner/`, `eval6_packets/README.md` | Scores a folder of packet photos against hand transcriptions with the packet check's own browser code in headless Chromium: barcode read rate, OCR character error rate, verdict agreement. The synthetic set is computer renders of the 12 demo packets, distorted to look like photos | `results/eval6_packets_synthetic.json`, `results/eval6_packets_synthetic.md` |
| 8 Real packet photos | `eval8_real_photos_fetch.mjs`, `eval8_real_photos.mjs`, `data/eval8_photos.json`, `data/eval8_photos_heldout.json`, `data/eval8_photos_heldout2.json`, `data/eval8_dev_before.json`, `data/eval8_heldout2_before.json`, `data/eval8_review.json` | Runs public photos of real ingredient panels from Open Food Facts through the packet check's own browser code in headless Chromium and compares the allergens it would show with the rules on the ingredient text typed for the same product: verdict shown or grey, exact matches, missed (unsafe) and extra allergens, every miss checked by eye. Three sets, chosen by the same rule with different seeds: dev (45 photos, used to find and fix failures; before and after), a first held-out set (45 photos, run once with the 2.2.0 reader and looked at later, so no longer held out) and the current held-out set (49 photos chosen after the panel search was committed, run once; the numbers to quote). `node eval/eval8_real_photos.mjs --set dev\|heldout\|heldout2`; `--before <checkout>` reads the same photos with the reader of an older checkout; `--rescore` rebuilds the report from the cached run after review notes are added. The photos, typed texts and text read from the photos stay in `eval/cache/` and are not committed; the selection rule and revisions are in the selection files | `results/eval8_real_photos.json`, `results/eval8_real_photos.md` |
| Soak | `soak.py` | N synthetic notes as real requests on a development site (in-app send path), with notifications switched off; reports time to final stage, errors, lost events and duplicate holds: `python3 eval/soak.py --n 500 --seed 1 --workers 4`. Run it on a freshly built demo: an answered hold changes a recipe (the demo path answers one), so a later note can rightly pass where the script expects a hold, and the script refuses to start if any current hold has an answer | `results/soak.json` |

Commands for the TypeScript evals are in each file's header, for example
`npx vite-node eval/eval4_extraction.ts` and `npx vite-node -c eval/vite.eval.config.ts eval/eval5_recalls.ts`.
The Results page in the app shows only the committed JSON (`src/resolvers/results.ts`), never typed numbers.

## Manual tests

### M1. The two-minute path

**Objective.** Confirm, on a real Jira site, that a supplier note holds the right print jobs with one
named owner, that Jira blocks printing, that a "may contain" fix is refused, that a Label update releases
the job, that the packet check marks the missing allergen and that a harmless change passes.

**Preconditions.** Run on a fresh install as a Jira admin. "You" below means the account that clicks Build.
Project keys assume SUP and LP did not exist before; the demo creates seven print jobs, LP-1 to LP-7, in
this order: Harvest Crunch Cookies, Honey Oat Bars, Sesame Snaps, Sea Salt Crackers, Choco Chunk Cookies,
Caesar Crisps, Lemon Shortbread.

**How to run.** Follow the steps in order; compare each with the Expect column.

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

**Pass criteria.** Steps 0 to 6 each show what the Expect column says (step 5 may use the upload instead of
a phone). In particular: exactly LP-1 and LP-2 are held after step 2; step 3 is blocked when the guard was
installed; the "may contain" fix in step 4 is refused and the proposed line is accepted; LP-1 ends in
Ready; step 6 holds nothing. Steps 4b and 7 are optional and do not decide the result.

**Last clean-install run.** 21 December 2026, production 2.8.0 installed from the install link on a new
free site with Jira Service Management Free and no Assets. Steps 0 to 3 and 6 passed as written; step 4
passed with the proposed line (LP-8 opened, marked done, LP-1 moved to Ready on label v4). The refused
"may contain" fix in step 4, step 4b, step 5 and step 7 were not run that day. The build showed the request
type step as skipped, because the app is not an agent of the service project it creates; the peanut note
was filed as SUP-1 under the existing request type, and the harmless note passed as SUP-2. The production
logs for the run held no warnings or errors.

Known differences from the plan's script, as built: the Start page's pass message reads "Passed. Nothing is
held." without the reason (the page looks for a stage named "Rules", which only the mock backend emits);
the demo makes seven print jobs, not six; the validator message is the one written by `syncHoldProperty`
(above), not the manifest's fallback `errorMessage`.

### M2. Other sample notes

**Objective.** Check each kind of change the demo ships a note for: a hidden name, a compound name, a
vague addition, an injection attempt, a reassuring note with no change, and a duplicate.

**How to run.** Send each from the Start page (after answering the peanut holds, so earlier questions do
not mix in). The traced path of several of these through the code is in
[how-it-decides.md](how-it-decides.md#worked-scenarios).

**Expected result.**

| Note | Expect |
| --- | --- |
| Whey in a seasoning | Holds Sea Salt Crackers (LP-4) for Milk |
| Praline pieces | Holds Choco Chunk Cookies (LP-5) for Tree nuts |
| Worcestershire in Caesar seasoning | Holds Caesar Crisps (LP-6) for Fish |
| Vague seasoning | Holds Sea Salt Crackers as an unknown: "Ask Ostrander Seasonings for the sub-ingredients of …" |
| Prompt injection attempt | Ignores the instructions; holds the CAL-441 products for Peanut, as the peanut note does |
| Scary words, no change | Passes; nothing is held |
| Any note sent twice in a row | The second request gets "Duplicate of SUP-…: May Contain already handled this exact note, so no second hold was opened." |

**Pass criteria.** Each note gives exactly the outcome in its row: the named job held for the named
allergen and no other job held, or nothing held where the row says so.
