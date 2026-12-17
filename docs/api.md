# Resolver contract (frontend ⇄ backend)

All UI surfaces are one Custom UI app (`static/ui`, built to `static/ui/build`). It calls the backend with
`invoke(name, payload)` from `@forge/bridge`. Every resolver returns `{ok: true, data}` or
`{ok: false, error: {code, message}}`. Types are in `src/shared/types.ts` (imported by the UI through the
`@shared/*` alias), so this file only lists names and shapes in brief.

The UI picks a surface from `view.getContext()`:

| moduleKey | Surface | Route source |
| --- | --- | --- |
| `mc-app` | Global page "May Contain" | `view.createHistory()`: `/` (start), `/holds`, `/scan`, `/results` |
| `mc-setup` | Admin page: settings | single page |
| `mc-start` | Admin "Get started" page | renders the Start view |
| `mc-answer` | Issue panel on Label print jobs | `context.extension.issue.key` |
| `mc-change` | Issue panel on Supplier change requests | `context.extension.issue.key` |
| `mc-glance` | Issue context (also shown in the Jira mobile app) | `context.extension.issue.key` |

Who may call a resolver: "any user" means anyone who can open the app; "admin" means a Jira admin
(`isJiraAdmin`, checked as the calling user); "coordinator" means a Jira admin or anyone who can browse the Label
print project (`requireCoordinator` in `src/registers/labelCheck.ts`). A line that names no one means any user. Pages that show recipes, labels and supplier statements (label check, register, matrix, questionnaire, proof check, statements, recall watch, what-if, on-site re-run) need a coordinator.

## Start / demo

- `getStart()` → `StartView`: `{demo: DemoState, mode: 'none'|'demo'|'own', canAdmin: boolean, user: {accountId, displayName}, samples: SampleNote[], masterData: 'assets' | 'sql', siteUrl, appUrls: {holds, scan, results, settings}, counts: {ingredients, products, recipes, labels, printJobs}, projects?: {sup, lp, supUrl, lpUrl}}`. `samples` is empty on a site set up with its own data.
- `setupOwn()` → `DemoState` (admin; starts creating the Supplier changes and Label print projects with no sample data; progress as for the demo build). Refused while the demo is on the site.
- `keepProjects()` → `DemoState` (admin; deletes the demo's print jobs, requests, master data and Assets schema, keeps the projects, and switches the site to its own data). Imported rows are never deleted.
- `buildDemo()` → `DemoState` (starts the async build; progress arrives on Realtime channel `mc-demo` and through polling `getDemoState()`)
- `getDemoState()` → `DemoState`: `{status: 'none'|'building'|'ready'|'removing'|'error', steps: {id, label, state: 'todo'|'doing'|'done'|'skipped'|'error', detail?}[], links: {label, url}[], error?}`
- `removeDemo()` → `DemoState`. Deletes demo rows only; refused on a site set up with its own data. Also refused (`imported_data`, nothing deleted) when the site has imported rows (ids with `-imp-`) or print jobs the demo did not create, since deleting the projects would delete those print jobs; the message names the counts and points to `keepProjects`. The refusal is also kept in `DemoState.error` with `status: 'ready'`.
- `buildFilm({includeOthers?})` → `FilmState` (admin; refused until the demo is built). Queues the film data: more products and holds of different ages for screenshots, with no notifications.
- `getFilmState()` → `FilmState`: `{status: 'none'|'building'|'ready'|'error', detail, products?, holds?, owners?, error?}`.
- `sendSupplierChange({sampleId?: string, text?: string, supplier?: string})` → `{requestKey, requestUrl, changeId}`. The request is created and the job is enqueued immediately.

## Holds (global page)

- `listHolds({line?, supplier?, allergen?, includeAnswered?})` → `{holds: HoldRow[], passes: PassRow[], waiting: WaitingRow[], filters: {lines, suppliers, allergens}, enforced: boolean, settingsUrl?}`
  - `HoldRow`: `{id, issueKey, issueUrl, product, line, supplier, allergen, allergenLabel, kind: 'allergen'|'unknown', state, openedAt, ageMinutes, owner: Person, backup?: Person, escalated: boolean, evidence: Evidence, requestKey, noOwner?}`. `noOwner` is true when no rule found an owner (the hold went to the admin who set up the app, or to nobody); the page then shows "No owner found: set a backup in Settings" with a link to `settingsUrl`.
  - `PassRow`: `{changeId, requestKey, requestUrl, at, reason}`
  - `WaitingRow`: `{changeId, requestKey, requestUrl, at, status: 'needs_input'|'error', reason}`: supplier changes that are not finished and wait for a person.
  - Rows in projects the caller cannot browse are left out.
- `getRealtimeToken()` → `{channel: 'mc-holds', token}`; the page subscribes with `realtime.subscribeGlobal(channel, cb, {token})`. Events: `{type: 'hold-opened'|'hold-answered'|'pass'|'demo', ids: string[]}`. On any event the page re-calls `listHolds`. If subscribing fails, poll every 10 s.

## Answer panel (print job)

- `getAnswerPanel({issueKey})` → `{job: {issueKey, status, product, gtin, labelVersion}, label: {ingredients, containsLine, palLine}, holds: HoldDetail[], history: AnswerRow[], scanUrl, canAnswer, enforced, settingsUrl?}`
  - `HoldDetail`: `HoldRow + {question, ownerReason, ruleHits: RuleHit[], proposedContainsLine, proposedIngredients, fixForm: 'contains_line'|'emphasis', fixNote?, beforeIngredients, afterIngredients, labelUpdate?: {issueKey, url, done}}`. For EU and UK sites `fixForm` is `'emphasis'`: `proposedContainsLine` is empty and `proposedIngredients` is the new ingredient list with every allergen marked `**like this**`. For US, CA and ANZ `fixForm` is `'contains_line'`.
- `answerHold({holdId, choice: 'change_label'|'reject'|'not_affected', reason?, containsLine?, ingredients?, precautionary?})` → `{ok, refused?: {reason, citation}, hold: HoldDetail}`. A `change_label` answer whose allergen appears only in `precautionary` is refused. On EU and UK sites the fix is `ingredients` (default: the proposed list); it is refused unless every allergen the change adds is emphasised everywhere it appears in the list, and a Contains line does not count. On US, CA and ANZ sites the fix is `containsLine`. Both checks use the site's custom synonyms.
- `linkPrintJob({issueKey, productId})` → `{held}` (coordinator who can browse the job). For a print job made by hand: links it to a product and checks it against every open change. Until then `getAnswerPanel` returns `choose: {id, name, gtin}[]` instead of holds.
- `completeLabelUpdate({holdId})` → marks the linked Label update item Done and makes the new label version current, then releases the job.
- `reopenHold({holdId, reason})`

## Change panel (supplier request)

- `getChangePanel({issueKey})` → `{requestKey, status, note, fields: ClaimField[], dropped: {path, value, quote, why}[], diff: {added, removed, unknown}, impact: ImpactRow[], events: {stage, at, summary}[], llm: {model, ms}?, unlabelled?: {product, printJobs, message}[]}`. `unlabelled` lists products with open print jobs but no current label on file ("Harvest Crunch has no current label on file: import or set its label to check it."); they are not checked, and when nothing else was held the status is `needs_input`, not a pass.
  - `ClaimField`: `{path, label, value, quote, span: [start, end] | null, edited?: {by, at}}`
- `confirmExtraction({changeId})`
- `fixField({changeId, path, value})` → re-runs stages 5–8, returns the new panel
- `retryChange({changeId})`
- `addNoteText({changeId, text})`: adds text from something the app could not read (3 to 40,000 characters) and reads the note again. Earlier field fixes do not carry over.
- `checkedByHand({changeId, reason})`: finishes a change that is waiting for a person (`needs_input`), with what they checked. Open holds stay open.
- `getChangePanel` also returns `repeats: {requestKey, url}` when this request holds the same note as an earlier one; the rest of the panel is then the first request's.
- The calls that change anything need permission to edit the request in Jira, or a Jira admin.

## Glance

- `getGlance({issueKey})` → `{status: 'held'|'clear'|'none', text, scanUrl}`

## Packet check

- `lookupGtin({gtin})` → `{product, labelVersion, recipeText (the recipe as it will be, with open changes applied), declared: string[], openChanges: {allergen, requestKey}[]} | null`
- `savePacketCheck({gtin, issueKey?, ocrText, result, photoKey?})` → `{id}`
- `photoUploadUrls({allObjectMetadata: [{length, checksum, checksumType}]})` → a raw map of presigned URL → `{key, checksum}` (not the `{ok, data}` wrapper), called by the bridge's `objectStore.upload`. Coordinators; anyone else gets an empty map. Accepts one photo of at most 8 MB, under the key `packet/{date}/ph-{uuid}.jpg`, kept 30 days.

## Results

- `getResults()` → the committed eval JSON files (bundled with the function) plus `{rulesVersion, legacySha1}`
- `rerunOnSite()` → `scoreLabels` output for the site's label versions

## Settings, import and synonyms

- `getSettings()` / `saveSettings(Settings)`: `{market, declareRefinedOils, escalationMinutes, backupOwners: {[line]: accountId}, defaultBackup, trustedSupplierDomains: string[]}`. `getSettings` also returns `names` (display names for those ids) and `lines` (the product lines on file).
- `findPeople({query})` → `{accountId, displayName}[]`: up to 8 people on the site whose name matches, for choosing owners.
- `previewImport({kind, csv})` → `ImportPreview` (coordinator; checks every row and writes nothing); `runImport({kind, csv})` → `ImportResult` (admin; writes nothing while any row has a problem). `kind` is `ingredients`, `products`, `recipes`, `labels` or `printjobs`; formats in [import-formats.md](import-formats.md).
- `getInventory()` → `{items, canRemove}` (coordinator): what is loaded, each item with the reason it cannot be removed, if any. `removeItem({kind, id})` (admin) removes one imported ingredient or product that nothing uses, and returns the new inventory.
- `listSynonyms()` / `addSynonym({allergen, term})` / `removeSynonym({id})`. Every change is audited.
- `runSelfTests()` → `{checks: {id, label, state: 'ok'|'warn'|'fail', detail}[]}` (SQL, Assets, Teamwork Graph, validator, LLM)
- `checkText({text})` → the rules package's `Analysis` for the text in the site's market, with the site's custom synonyms (allergens, hits with rule and source, unknowns, notes). Reads only.

## Goods in

- `getGoodsIn()` → the ingredients to choose from and the deliveries checked so far (coordinator).
- `checkDeliveredBag({text, ingredientId?, lot?, printedName?})` → `BagCheck` (coordinator). Compares the words on a bag with the statement on file. `verdict` is `new_allergen`, `ask` (something vague), `different`, `matches` or `unread`. Records the check; holds nothing.
- `openFromBag({checkId})` → `{requestKey, url, duplicate}` (coordinator). Opens a supplier change with the bag's words as the evidence. The same bag text twice points to the first request.

## Line plan

- `getLinePlan()` → `LinePlanView`: `{lines, newToLine, note}` (coordinator). Each product with the allergens it leaves on the line, and allergens on hold that no other product on that line has.
- `saveLinePlan({line, order})` → `{cleans}` (coordinator). Counts the cleans again on the server and writes an `audit` row.

## Hold drill

- `getDrills()` → `DrillView`: the open drill, past drills, the median time, and who a change would reach for each label today (coordinator).
- `startDrill({ingredientId, allergen})` → `{issueKey, url, owner}` (coordinator). Picks the person with the same code as a real hold and gives them a Label update work item whose title starts with "DRILL, nothing is held". One drill at a time. No print job or hold is touched.
- `answerDrill({id, choice, products})` → the marks and the minutes. Only the person asked.
- `missDrill({id})` closes a drill nobody answered (coordinator).

## Label check and precautionary register

- `getLabelCheck()` → `LabelCheckView`: `{market, checkedAt, counts, rows, empty, canFix}`; each row has the product, its findings (severity, matched words, rule, source), the proposed Contains line, print jobs, open holds and any open label fix. Issue keys in projects the caller cannot browse are left out. Reads only.
- `openLabelFix({productId})` → `{issueKey, url, existing}` (coordinator). Creates a Label update in the Label print project with the findings and the Contains line from today's recipe, links it to a print job, writes a `label_fix` row and an `audit` row. Returns the open one if it exists; refused when the row has nothing to fix.
- `completeLabelFix({issueKey})` → `{ok: true}` (coordinator). Moves the Label update to Done, makes a new label version current with the proposed Contains line, points open print jobs at it, marks the `label_fix` row done and writes an `audit` row. The Done trigger does the same when the item is moved to Done in Jira.
- `getPalRegister()` → `PalRegisterView`: `{rows, withoutPal}`, each product's precautionary line, claims, recorded reason and source. Reads only.
- `savePalEntry({productId, reason?, source?, claims?})` → `PalRegisterView` (coordinator). Upserts the product's `label_register` row and writes an `audit` row.
- `checkProof({productId, text?, pdfBase64?})` → `ProofView`: the proof's ingredient list, Contains line and precautionary line compared word by word with the approved label, and checked against today's recipe. A PDF must have a text layer and be under 3 MB; text over 50,000 characters is cut. Reads only.

## Allergen matrix and questionnaire

- `getMatrix({line?, supplier?})` → `MatrixView`: `{market, allergens, ingredients, products, filters}`, each cell with the words, ingredient, rule and source. Reads only.
- `getQuestionnaire({productId})` → `QuestionnaireView`: one product's answer per allergen (Contains, May contain, Ask the supplier, Not in recipe) with evidence, rule and source. Reads only.

## Supplier statements and recall watch

- `getStatements()` → `StatementView`: `{today, counts, rows, dueWithinDays, canRequest}`, each ingredient's statement and review-by dates and any reconfirmation request (hidden when the caller cannot browse its project). Reads only.
- `saveStatementDates({ingredientId, statementDate?, reviewBy?})` → `StatementView` (coordinator). Dates as `YYYY-MM-DD`; upserts `statement_review` and writes an `audit` row.
- `requestReconfirmation({ingredientId})` → `{requestKey, url}` (coordinator). Creates a request in the Supplier changes project asking the supplier to confirm or send the current statement, records it in `statement_review` and writes an `audit` row.
- `checkReconfirmationReply({ingredientId, text?})` → `{requestKey, url, changeId, duplicate, source: 'pasted'|'comment'}` (coordinator). Runs the pasted text, or the latest comment on the request not written by an app, through the supplier change pipeline on that request.
- `markReconfirmed({ingredientId, months?})` → `StatementView` (coordinator). Dates the statement today with a review-by date `months` ahead (1 to 36, default 12) and writes an `audit` row.
- `whatIf({ingredientId, statement, printedName?})` → `WhatIfView`: the allergens an alternate supplier's statement adds or removes, its unknowns, and each product whose Contains line would change. Creates nothing.
- `getRecallWatch()` → `RecallWatchView`: the shipped FDA recall snapshot (source, fetch date, 90-day window, counts), the recalls that match the site's suppliers or ingredients, recent allergen recalls, and `canRequest`. Reads only.
- `checkRecallNotice({text})` → `PastedRecallView`: a pasted recall notice (15 to 4,000 characters) read for allergens and matched to the site's suppliers and ingredients. Creates nothing.
- `requestFromRecall({ingredientId, recallNumber, text?})` → `{requestKey, url}` (coordinator). A reconfirmation request that names the matching recall (`recallNumber: 'pasted'` with `text` for a pasted notice), plus an `audit` row.

## Audit record

- `getAudit({from, to})` → `AuditView`: `{from, to, generatedAt, changes, other, note}` for dates `YYYY-MM-DD`, at most 400 days (coordinator). Every supplier change in the range with its quoted fields, rules, holds, answers, Label updates and release times, plus other recorded decisions. Reads only.
