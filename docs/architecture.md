# Architecture

May Contain is one Forge app (`manifest.yml`, Node.js 24 runtime, arm64). A supplier's note becomes a Jira
Service Management request; a queue consumer reads it, decides with fixed rules whether any printed label
now misses an allergen, and holds the affected print jobs in Jira until one named person answers.

Everything below describes the code as it is in `src/`, `static/ui/` and `packages/rules/`.

## Overview

```mermaid
flowchart TD
  N["Supplier note<br/>email or portal"] --> R["JSM request<br/>project SUP"]
  U["Start page: Send a supplier change<br/>resolver sendSupplierChange"] -->|"creates the request"| R
  R -->|"avi:jira:created:issue<br/>trigger onIssue"| I["Stage 1 intake<br/>idempotency key, supplier_change row"]
  U -->|"same call, no wait for the event"| I
  I --> Q[["Queue mc-change"]]
  Q --> S2
  subgraph C["Consumer processChange, 900 s"]
    S2["2 Text<br/>pipeline/process.ts, pipeline/pdf.ts"] --> S3["3 Extract<br/>llm/extract.ts via Forge LLM<br/>fallback: pattern reader"]
    S3 --> S4["4 Verify quotes<br/>pipeline/verify.ts"]
    S4 --> S5["5 Resolve ingredient<br/>pipeline/evaluate.ts"]
    S5 --> S6["6 Allergen diff<br/>pipeline/evaluate.ts + packages/rules"]
    S6 --> S7["7 Impact walk<br/>db/repo.ts on Forge SQL"]
    S7 --> S8["8 Act<br/>graph/teamwork.ts, jira/holds.ts"]
  end
  KVS[("KVS<br/>settings, demo manifest")] -.->|"market, backups"| S8
  S8 --> SQL[("Forge SQL<br/>hold, change_event, supplier_change")]
  S8 --> P["Issue property maycontain.hold<br/>app fields, status On hold<br/>comment, notification"]
  P --> V{{"Validator mc-print-gate<br/>blocks Send to print"}}
  S8 --> RT["Realtime publishGlobal<br/>channel mc-holds, ids only"]
  RT --> UI["Custom UI surfaces<br/>Labels on hold, panels, glance"]
  SQL --> UI
  UI -->|"answers through resolvers"| SQL
  RV["Rovo agent mc-agent<br/>MCP module mc-mcp"] -->|"read-only actions"| A["rovo/actions.ts + views.ts"]
  A --> SQL
  PH["Phone browser, route /scan<br/>barcode, OCR and rules on the device"] -->|"lookupGtin"| SQL
  PH -->|"Report: savePacketCheck"| SQL
  PH -->|"optional photo via photoUploadUrls"| OS[("Object Store<br/>30-day expiry")]
  AS[("Assets schema<br/>demo master data")] -->|"demo build, hourly sync"| SQL
```

## Module map

| Manifest module | Key | What it does | Function / resource |
| --- | --- | --- | --- |
| `jira:issuePanel` | `mc-answer` | Answer panel on a print job: the question, evidence card, three answers, history, QR to the packet check | resource `ui`, function `resolver` |
| `jira:issuePanel` | `mc-change` | Supplier change panel on a request: note with quote highlights, fields, dropped fields, diff, impact, stage timeline, Fix / Confirm / Retry | `ui`, `resolver` |
| `jira:issueContext` | `mc-glance` | One-line status ("Allergen hold: Peanut · ask …") and a "Check packet" link; the surface the Jira mobile app shows | `ui`, `resolver` |
| `jira:globalPage` | `mc-app` | Routes `start`, `holds`, `labels`, `matrix`, `statements`, `audit`, `import`, `scan`, `results` (`layout: blank`, own header and tabs in `AppShell.tsx`) | `ui`, `resolver` |
| `jira:adminPage` | `mc-setup` | Settings: market, refined oils, escalation time, backup owners, trusted domains, synonyms, self-test (`useAsConfig`) | `ui`, `resolver` |
| `jira:adminPage` | `mc-start` | "Get started" page: renders the Start view (`useAsGetStarted`) | `ui`, `resolver` |
| `jira:workflowValidator` | `mc-print-gate` | Expression validator on "Send to print": passes when `maycontain.hold` is missing or `open == 0`, otherwise returns the property's `message` | expression only, no function |
| `trigger` | `mc-on-issue` | `avi:jira:created:issue` (requests in project SUP) and `avi:jira:updated:issue` (a Label update moved to Done), `ignoreSelf: true`, a filter expression that passes only SUP and LP issues (it fails open, and the handler checks the project again) | `onIssue` → `src/triggers.ts` |
| `trigger` | `mc-on-install` | Install and upgrade: pushes a `mc-migrate` job | `onInstall` |
| `consumer` | `mc-change-consumer` | Stages 2–8 for one change | `processChange`, 900 s |
| `consumer` | `mc-demo-consumer` | Build or remove the demo | `buildDemo`, 900 s |
| `consumer` | `mc-migrate-consumer` | Apply SQL migrations | `migrate`, 900 s |
| `scheduledTrigger` | `mc-escalate` | Every 5 minutes: escalate unanswered holds to a backup | `escalate`, 300 s |
| `scheduledTrigger` | `mc-sync` | Hourly: apply migrations, copy Assets ingredient statements into SQL | `syncAssets`, 900 s |
| `webtrigger` | `mc-dev` | **Development only** (see below) | `devTools` |
| `llm` | `mc-llm` | Model access for stage 3 | used by `src/llm/extract.ts` |
| `sql` | `main` | Forge SQL (mysql engine), 17 migrations in `src/db/schema.ts` | |
| `objectStore` | `photos` | Packet photos the user chose to save | `photoUploadUrls` resolver |
| `jira:entityProperty` | `mc-hold-property` | Indexes `maycontain.hold.open` (`maycontainOpen`) and `.allergens` (`maycontainAllergen`) for JQL | |
| `jira:customField` | `mc-field-hold`, `mc-field-label-version` | Read-only "Allergen hold" and "Label version" fields, set by the app | `src/jira/fields.ts` |
| `rovo:agent` | `mc-agent` | Explains holds and, when the person confirms, files a note, checks a bag or starts a drill; prompt in `resource/agent/prompts/agent.md` | actions below |
| `action` | `mc-list-holds`, `mc-explain-hold`, `mc-products-using`, `mc-check-list`, `mc-what-if`, `mc-recall-check`, `mc-line-plan`, `mc-label-check`, `mc-statements-due` | All `actionVerb: GET`; read Forge SQL and the rules package. `mc-what-if` (agent only, not an MCP tool) previews an alternate supplier statement and creates nothing. `mc-recall-check` matches a pasted recall notice, or the shipped FDA recall snapshot, to the site's suppliers and ingredients and creates nothing. `mc-line-plan` gives each line's run order with the fewest full cleans. `mc-label-check` runs the label check (red and amber first) and `mc-statements-due` lists supplier statements by review date; both need a coordinator | `actListHolds`, `actExplain`, `actUsing`, `actCheck`, `actWhatIf`, `actRecall`, `actLinePlan`, `actLabelCheck`, `actStatements` → `src/rovo/actions.ts` |
| `action` | `mc-file-change`, `mc-check-bag`, `mc-start-drill` | `actionVerb: CREATE`, so Rovo asks the person to confirm before each runs. They call the same functions as the app's buttons, as the person in chat, with the same coordinator check: `sendSupplierChange`, `checkDeliveredBag` and `openFromBag`, `startDrill`. None can answer, release or change a hold. Agent only, not MCP tools | `actFileChange`, `actBag`, `actDrill` → `src/rovo/actions.ts` |
| `rovo:skill` | `mc-allergen-check` | Skill directory `skills/allergen-check` that uses `mc-check-list` and `mc-explain-hold` | |
| `rovo:mcp` | `mc-mcp` | Exposes `mc-check-list`, `mc-list-holds`, `mc-explain-hold`, `mc-products-using`, `mc-recall-check`, `mc-line-plan`, `mc-label-check` and `mc-statements-due` as MCP tools, all read-only | |

All Custom UI surfaces are one React build (`static/ui/build`). The UI picks a surface from
`view.getContext().moduleKey` (`static/ui/src/env.ts`). Every resolver is defined in
`src/resolvers/index.ts`; the contract for each one, with its inputs and who may call it, is in
[api.md](api.md).

### Development-only web trigger

`webtrigger` `mc-dev` (`src/dev.ts`, operations in `src/devOps.ts`) runs smoke tests, spikes and the eval
recorders from the command line (`scripts/dev.sh`). It requires the header `x-mc-dev` to equal the
encrypted `MC_DEV_KEY` variable and can call any Jira REST path as the app and run any SQL statement. It
exists for development and is removed from the manifest before the production deploy. `src/index.ts` also
imports `./devOps`, so that import goes with it.

## The pipeline

One supplier note runs through eight stages. Stage 1 runs where the note enters; stages 2–8 run in the
`mc-change` consumer (`processChange` in `src/pipeline/process.ts`). Each stage sets
`supplier_change.stage` and, where noted, appends a row to `change_event`, which the change panel shows as a
timeline.

| Stage | File | What it does | Writes |
| --- | --- | --- | --- |
| 1 Intake | `pipeline/process.ts` `intake()`; called by `answers.ts` `sendSupplierChange` and `triggers.ts` | Hashes the normalised note (SHA-256, first 40 hex) into an idempotency key. A note equal to one whose change still has open holds, or is under 10 minutes old, is a duplicate and is not queued again. Otherwise inserts the change and pushes `{changeId}` to `mc-change` | `supplier_change` row (`queued`); `change_event` `intake` |
| 2 Text | `process.ts` `noteFromIssue`, `pipeline/pdf.ts` | Summary + description (ADF to text) + `text/*` attachments under 200 KB + the text layer of PDFs (up to 5 MB, first 20 pages). Scanned PDFs add a line asking the coordinator to paste the text | `supplier_change.note_text`; `change_event` `text` |
| 3 Extract | `llm/extract.ts`, `llm/schema.ts` | Forge LLM `chat()` with a short literal prompt; output parsed with zod; one repair attempt. When the model is busy (rate limit, token limit, timeout) the change goes back on the queue with a delay of 30, 60 and then 120 s, up to 3 times; after that, or for any other failure, the pattern reader. Skipped when a person has already fixed fields | `change_event` `extract` (model and time, or "Model unavailable; read with the pattern reader"); "Model busy (…); trying again in N s" while waiting |
| 4 Verify quotes | `pipeline/verify.ts` | Every field's `quote` must be a substring of the note after normalising case, spaces, curly quotes and dashes, and its `value` must sit inside the quote. Failing fields are dropped. Spans map back to the original note for highlighting | `supplier_change.claim_json` (verified fields only); `change_event` `verify` with the dropped list |
| 5 Resolve | `pipeline/evaluate.ts` `resolveChanges` | Exact item code → supplier + name → fuzzy token-sort ratio ≥ 0.9. A fuzzy match adds an unknown question, "please confirm this is the right item", on any run where the extraction has not been confirmed | `change_event` `resolve` |
| 6 Diff | `evaluate.ts` `applyChange`, `evaluateProduct`; `packages/rules` | Applies the change to the ingredient's label text, runs the rules on the ingredient before and after and on the whole recipe, and compares with the printed Contains line (`parseContainsLine`). New and undeclared → hold; already declared → no hold; vague parts → unknown | `supplier_change.result_json` (`diff`); no separate event |
| 7 Impact | `db/repo.ts` `productsUsing`, `currentLabel`, `openPrintJobs` | SQL walk: ingredient → recipe lines → products → current label version → print jobs in Draft, Ready or On hold | `result_json` (`impact`); no separate event |
| 8 Act | `process.ts`, `graph/teamwork.ts` `pickOwner`, `jira/holds.ts` | Per held job: pick one owner, insert one `hold` row per allergen or unknown (unique on change + job + allergen), write `maycontain.hold` **first**, then transition to On hold, assign, comment, notify. With nothing held: comment the pass reason on each job and on the request. If a new allergen reaches products that have no print job, the reason says so and the change panel shows "New on the label, but no print job to hold" | `hold` rows; `supplier_change.status` `held` / `passed` / `needs_input`; `change_event` `act` or `needs_input`; Realtime `hold-opened` or `pass` |

If no ingredient matches at stage 5 (and the note is not a "no change" note), the change stops as
`needs_input`, the request gets a comment, and nothing is held: the app cannot tell which jobs are
affected. A coordinator fixes the item code or ingredient in the change panel (`fixField`, which only
accepts words that appear in the note) and stages 5–8 run again.

Any exception sets the change to `error`, appends an `error` event, publishes to Realtime and re-throws. The
change panel then shows the failure and a Retry button (`retryChange`). Re-runs are safe because hold rows
are unique per change, job and allergen, and each insert looks for an existing row first (Forge SQL can report a
duplicate key only as "Unknown SQL execution error").

## The model's job and the rules engine's job

| | Model (stage 3) | Rules engine (stage 6) |
| --- | --- | --- |
| Input | The note text only | Ingredient label text before and after, the recipe, the printed Contains line, site settings |
| Output | `ChangeClaim`: supplier, date, and per change the kind, item code, old/new ingredient, new supplier, sub-ingredients; each field `{value, quote}` | Allergen hits with rule id, matched words, span and citation; unknowns; proposed Contains line |
| Decides allergens | No. The prompt says "Do not name or guess allergens"; the schema has no allergen field | Yes, from `packages/rules/data/*.yaml` (one file per allergen, each row cited) |
| Checked by | Stage 4: any field whose quote is not in the note is dropped | Unit, table and golden tests (see `docs/testing.md`) |
| If unavailable | The pattern reader in `extract.ts` returns the same shape; stage 4 checks it the same way | Pure TypeScript with no Forge imports; the same code runs in functions, the browser and the evals |

The model has no tools and no write access. Holds can only be released by a person through
`answerHold` / `completeLabelUpdate`, which check that the caller is the owner, the backup or a Jira admin
(admin answers are stored as `override`).

## Owner selection (stage 8)

`pickOwner` in `src/graph/teamwork.ts` stops at the first rule that gives a person:

| Order | Rule | Reason shown on the panel |
| --- | --- | --- |
| 1 | The label version's owner, if the account is an active, human (`accountType: atlassian`) user | "Owner of the {product} label (v{n})" |
| 2 | Last approver: the most recent human who moved the print job (or the label's Jira item) to a status matching Ready, Approved or Printed in the last 90 days (issue changelog) | "Last approved a {product} print job ({age})" |
| 3 | Top recent contributor with score > 0 | "Recent contributor: … (Teamwork Graph)" or "(issue history)" |
| 4 | The product line's backup owner (settings) | "Backup owner for the {line} line" |
| 5 | The site's default backup owner (settings) | "Site backup owner (no label owner or recent contributor found)" |
| 6 | Nobody | "No owner found: set a backup owner in May Contain settings" (the hold still opens) |

Score for rule 3: `2·edited the job in 90 days (changelog) + 1·commented in 90 days (Teamwork Graph) +
1·on a team with the line's backup owner (Teamwork Graph) − 5·no updated work item in 30 days (Teamwork
Graph)`. The formula also has `+3·approved`, but anyone with an approval is already chosen by rule 2. Ties
go to the most recent activity. Bots and app accounts are excluded.

**Teamwork Graph fallback ([spikes.md](spikes.md), S6).** The persisted Cypher query first intended could not be
registered (`cypherQuery` is restricted), so the app uses curated queries (`jiraWorkItemComments`,
`atlassianUserWorkItems`, `atlassianUserInTeams`, `atlassianTeamMembers`) plus the Jira changelog. Graph
calls run as `asUser(accountId)` (offline impersonation) for the person who sent the change, or else the
site or line backup. Any graph error or empty result counts as "no signal", so ranking falls back to
issue history; the admin self-test reports "Scopes missing or switched off: owner picking falls back to
issue history".

**Escalation.** `mc-escalate` runs every 5 minutes. An `open` hold older than the escalation time
(default 240 minutes) goes to the line backup or site backup; if there is none, or it is the owner, to a
Teamwork Graph teammate of the owner. The hold becomes `escalated`, the property is re-synced, and a
comment, a notification and a reassignment follow.

## Where each kind of data lives

| Data | Home | Written by |
| --- | --- | --- |
| Suppliers, ingredients, recipes and recipe lines, products, label versions, print-job index | Forge SQL tables `supplier`, `ingredient`, `recipe`, `recipe_line`, `product`, `label_version`, `print_job` | Demo build; `completeLabelUpdate` (new label version); hourly sync (ingredient `statement` only) |
| Changes, holds, packet checks | Forge SQL `supplier_change`, `hold`, `packet_check` | Pipeline, answers, packet check |
| Audit trail | Forge SQL `change_event`, `answer`, `audit` (insert-only) | Pipeline, answers, settings and synonym changes, field fixes, refused label fixes |
| Custom synonyms | Forge SQL `synonym` (soft-deleted with `removed = 1`) | Settings page |
| Settings | KVS key `settings` | Settings page, demo build |
| Demo manifest (every id the demo created) and demo progress | KVS keys `demo:manifest`, `demo:state` | Demo build and removal |
| Site cloud id and base URL | KVS keys `site:cloudId`, `site:url` | First use |
| Hold state for the validator and JQL | Jira issue property `maycontain.hold` = `{open, allergens, message, updated}` | `syncHoldProperty` in `src/jira/holds.ts` |
| Hold summary for people | App fields "Allergen hold" (e.g. "Peanut: ask {owner name}") and "Label version" (e.g. "v3") | `syncHoldProperty` |
| Supplier notes | JSM requests in project SUP | In-app send, email, portal |
| Print jobs and label updates | Jira issues in project LP (company-managed, app-made workflow) | Demo build, `answerHold` |
| Demo master data in Assets | Schema "May Contain" (key `MAYC`), types Supplier, Ingredient, Recipe, Product, Label version | Demo build, when an Assets workspace exists |
| Packet photos | Object Store, key `packet/{date}/ph-{uuid}.jpg`, 30-day TTL | `photoUploadUrls` |

The impact walk always reads the SQL copy. Assets is written by the demo build so the data is visible as
Assets objects; the hourly sync copies only the "Ingredient statement" attribute back into
`ingredient.statement`, which the pipeline does not use for allergen decisions (it uses `label_text`).

## Coordinator registers

The global page also carries the coordinator's standing checks. They read the same master data as the
pipeline and decide nothing themselves: every allergen decision is a call into `packages/rules`.

| Piece | Where | What it does |
| --- | --- | --- |
| `checkLabel`, `parseClaims` | `packages/rules/src/claims.ts` | One label against a recipe: missing allergens, allergens only in "may contain" (FDA Q&A D.14), allergens declared but not in the recipe, vague ingredients, precautionary lines that name no allergen or have no recorded reason, free-from claims contradicted by the recipe or by "may contain", gluten-free claims with a gluten source (21 CFR 101.91 / Regulation (EU) 828/2014, below 20 ppm). Each finding has a rule id and a citation |
| Pure register functions | `src/shared/registers.ts` | `labelCheck`, `palRegister`, `allergenMatrix`, `questionnaire`, the audit wording (`auditDetail`) and CSV builders over `SiteData` (`src/shared/registerTypes.ts`). The same code runs in the resolvers and in the UI's mock backend |
| Loader | `src/registers/data.ts` | Reads `SiteData` from Forge SQL in one go |
| Label check resolvers | `src/registers/labelCheck.ts` | `getLabelCheck`, `openLabelFix` (a Label update work item in the Label print project with the findings and the Contains line from today's recipe), `completeLabelFix` (the new label version becomes current; a precautionary line that names a recipe allergen is dropped), `getPalRegister`, `savePalEntry` (each change is also an `audit` row), `checkProof` (a printer's proof as PDF text or pasted text: `readProof` finds its ingredient list, Contains and precautionary lines, `wordDiff` compares them with the approved label, and `checkLabel` compares the proof with today's recipe; reads only). The `avi:jira:updated:issue` trigger completes a label-check Label update moved to Done |
| Matrix resolvers | `src/resolvers/index.ts` | `getMatrix` (filters by line and supplier) and `getQuestionnaire` (one product: Contains, May contain, Ask the supplier, Not in recipe, each with the matched words, rule and source). Read-only |
| Audit record | `src/registers/audit.ts` | `getAudit(from, to)`: supplier changes in the range (from `supplier_change.result_json`: fields with quotes, rule hits with sources, unknown parts), their holds and answers (`hold`, `answer`), the Label update key and the release time (`hold.answered_at`), and the `audit` rows in words. At most 400 days per request. Coordinators only; issue keys in projects the caller cannot browse are left out. Note that removing the demo clears `supplier_change` and `hold`, while `answer` and `audit` are kept |
| Supplier statements and what-if | `src/registers/statements.ts` | `getStatements`, `saveStatementDates`, `requestReconfirmation` (a request in the Supplier changes project with the statement on file; its key goes in the demo manifest and `statement_review.request_key`, so the created-issue trigger does not read it as a supplier note), `checkReconfirmationReply` (the latest comment not written by an app, or pasted text, goes through `intake` on the same request, so the change panel shows the result), `markReconfirmed` (statement dated today, review again in 12 months), `whatIf` (`whatIf` in `src/shared/registers.ts`: the alternate statement as the ingredient's breakdown, through `evaluateProduct` for each product; nothing is written). Each change is also an `audit` row. It reminds and records; it does not verify suppliers |
| Recall watch | `src/registers/recallWatch.ts`, `src/shared/recallWatch.ts` | `getRecallWatch` (the FDA undeclared-allergen recalls reported in the 90 days before the release, from `src/generated/recalls.json`, written by `scripts/recall-snapshot.mjs` at release time, matched against the site's suppliers and ingredients), `checkRecallNotice` (a pasted notice read as one recall), `requestFromRecall` (the server matches again, then opens a reconfirmation request whose text names the recall; an `audit` row). A match names the supplier, or is the same kind of ingredient (at least two words of the ingredient's name end the product's name, no compound product, and an allergen the statement on file does not declare). The app makes no outside call |
| CSV import | `src/shared/importCsv.ts`, `src/registers/importer.ts` | Templates, an RFC 4180 parser and `validateImport` (pure; per-row errors with the column; at most 2,000 rows) turn a file into write operations. `previewImport` (coordinators) only validates; `runImport` (Jira admins) re-validates, refuses if any row has an error, then writes `supplier`, `ingredient` (with the rule table's allergens), `statement_review`, `product`, `recipe`/`recipe_line`, `label_version` (the older current version is retired and its print jobs repointed) and `label_register`. Assets is not written. One `audit` row per import |
| Goods-in check | `src/shared/goodsIn.ts`, `src/registers/goodsIn.ts` | `checkBag` compares a delivered bag's words with the statement on file. `openFromBag` creates a supplier change whose fields come from the bag itself, so no model reads it; the pipeline then matches, decides and holds as for any note |
| Line plan | `src/shared/linePlan.ts`, `src/registers/linePlan.ts` | `bestOrder` finds an order with the fewest full cleans. Products chain without a clean when each one's allergens are contained in the next one's, so the fewest cleans is a minimum chain cover, found by maximum matching. A test compares it with every possible order on 400 random days |
| Hold drill | `src/shared/drill.ts`, `src/registers/drill.ts` | Uses `whoIsAsked` from `src/pipeline/hold.ts`, the same routing as a real hold. The affected labels are worked out when the drill starts and are not sent to the page until it is answered |
| Tables | `src/db/schema.ts` v015-v017 | `label_register` (precautionary-line reason, cross-contact source and claims per product), `statement_review` (supplier statement dates and reconfirmation requests), `label_fix` (Label updates opened from the label check) |

Where a rule's source is not the market's own law (a derived-name rule cites a US label-reading guide in every market), screens for a non-US market show "Law for <market>" with `MARKETS[market].law` next to it (`static/ui/src/components/LawFor.tsx`); the rule data is unchanged.

Writes (Label update, register entries) need a Jira admin or someone who can browse the Label print
project. Issue keys shown on these pages are filtered by the caller's Browse permission.

## Sync and async paths

Resolvers, triggers and the web trigger have no `timeoutSeconds` in the manifest, so they run under the
platform's default limit (25 s for resolvers). Anything that calls the model or walks many Jira objects runs
in a consumer with 900 s.

| Path | Runs in | Why |
| --- | --- | --- |
| Panel and page reads, answers, label update, reopen, settings, Realtime token, `lookupGtin`, `savePacketCheck`, photo upload URLs | Resolver | Short; a person is waiting |
| In-app send: create request, write description, stage 1, push to queue | Resolver | Returns the request key at once; does not wait for the Jira event, which can arrive minutes later |
| Email and portal intake: read the note (including PDF text), stage 1, push to queue | Trigger `onIssue` | There is no JSM "request created" event; the issue-created event is the only door |
| Stages 2–8 | Consumer `processChange`, 900 s | Model call, Jira writes per job, Teamwork Graph calls |
| Demo build and removal | Consumer `buildDemo`, 900 s | Creates projects, workflows, an Assets schema and about 74 objects; progress goes to KVS and the Start page polls it every 1.5 s |
| Escalation | Scheduled, every 5 min, 300 s | No user context; idempotent |
| Assets sync and migrations | Scheduled, hourly, 900 s | |

`maycontain.hold` is written in the same step that opens a hold, before the status change and the
notification, so the validator never lags behind the hold table. Every answer, reopen and escalation calls
`syncHoldProperty` again.

## Failure modes

| Failure | What happens | Where |
| --- | --- | --- |
| Model busy (rate or token limit, timeout) | The change is queued again after 30, 60 and 120 s; the change panel shows "Model busy … trying again"; after the third try the pattern reader takes over | `retryableModelError` and `processChange` in `src/pipeline/process.ts` |
| Model down or invalid output after one repair | Pattern reader takes over; the extract event and the change panel say so; stage 4 checks its output the same way | `src/llm/extract.ts` `extract()` |
| A field the model invented | Dropped at stage 4 and listed under "not in the note" | `src/pipeline/verify.ts` |
| Prompt injection in the note | The prompt treats the note as data; the model cannot write anything; quotes are checked; allergens come from rules | `SYSTEM_PROMPT`, stage 4, stage 6 |
| No Assets workspace, or any Assets call fails during the build | Master data goes to SQL only (`masterData: 'sql'`); the build step says "App storage (Assets not available on this site)"; every feature works because impact reads SQL | `src/demo/build.ts` `buildAssets` |
| Validator not attached | Build step "Send to print guard" is marked skipped, "Holds are advisory on this project"; the holds page and answer panel show a warning banner; holds are still set (status, property, field, comment) | `validatorAttached` in `src/demo/jiraSetup.ts`; `enforced()` in `src/views.ts` |
| Realtime subscribe fails | The page polls `listHolds` every 10 s | `static/ui/src/realtime.ts` |
| Realtime publish fails | Logged and ignored; the pipeline continues | `src/realtime.ts` |
| Vague or unknown sub-ingredient ("natural flavour", "seasoning") | Held as an unknown question ("Ask {supplier} for the sub-ingredients of …"), never passed | stage 6, `hold.kind = 'unknown'` |
| Changed ingredient matched only fuzzily | Held with "please confirm this is the right item" (added on every run until a coordinator confirms the extraction in the change panel) | stage 5 |
| No ingredient matched | `needs_input`, comment on the request, no hold; fixed from the change panel | stage 8 |
| Scanned PDF or unreadable attachment | A placeholder line in the note asks the coordinator to paste the text | stage 2 |
| Teamwork Graph scopes missing or errors | Treated as no signal; history-only ranking | `twg()` in `src/graph/teamwork.ts` |
| App fields missing | `setAppField` returns false; the property and validator still enforce the hold | `src/jira/fields.ts` |
| Duplicate note (email sent twice, double click) | One change; an in-app duplicate gets a "Duplicate of …" comment | `idemKeyFor`, `intake` |
| Stage throws | Status `error`, error event, Retry in the change panel; re-runs do not duplicate holds | `processChange` |
| Camera denied or missing; weak OCR | Upload a photo and Paste text use the same pipeline; weak OCR shows "Can't read clearly", never a verdict | `static/ui/src/scan/` (see `docs/packet-check.md`) |

One limit worth knowing: the 10 s poll starts only when subscribing to Realtime fails. If the subscription
succeeds and a single event is lost, the page refreshes on the next event, not on a timer.
