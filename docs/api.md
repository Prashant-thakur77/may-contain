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

## Start / demo

- `getStart()` → `StartView`: `{demo: DemoState, mode: 'none'|'demo'|'own', canAdmin: boolean, user: {accountId, displayName}, samples: SampleNote[], masterData: 'assets' | 'sql', siteUrl, appUrls: {holds, scan, results, settings}, counts: {ingredients, products, recipes, labels, printJobs}, projects?: {sup, lp, supUrl, lpUrl}}`. `samples` is empty on a site set up with its own data.
- `setupOwn()` → `DemoState` (admin; starts creating the Supplier changes and Label print projects with no sample data; progress as for the demo build). Refused while the demo is on the site.
- `keepProjects()` → `DemoState` (admin; deletes the demo's print jobs, requests, master data and Assets schema, keeps the projects, and switches the site to its own data). Imported rows are never deleted.
- `buildDemo()` → `DemoState` (starts the async build; progress arrives on Realtime channel `mc-demo` and through polling `getDemoState()`)
- `getDemoState()` → `DemoState`: `{status: 'none'|'building'|'ready'|'removing'|'error', steps: {id, label, state: 'todo'|'doing'|'done'|'skipped'|'error', detail?}[], links: {label, url}[], error?}`
- `removeDemo()` → `DemoState`. Deletes demo rows only; refused on a site set up with its own data.
- `sendSupplierChange({sampleId?: string, text?: string, supplier?: string})` → `{requestKey, requestUrl, changeId}`. The request is created and the job is enqueued immediately.

## Holds (global page)

- `listHolds({line?, supplier?, allergen?, includeAnswered?})` → `{holds: HoldRow[], passes: PassRow[], filters: {lines, suppliers, allergens}, enforced: boolean}`
  - `HoldRow`: `{id, issueKey, issueUrl, product, line, supplier, allergen, allergenLabel, kind: 'allergen'|'unknown', state, openedAt, ageMinutes, owner: Person, backup?: Person, escalated: boolean, evidence: Evidence, requestKey}`
  - `PassRow`: `{changeId, requestKey, requestUrl, at, reason}`
- `getRealtimeToken()` → `{channel: 'mc-holds', token}`; the page subscribes with `realtime.subscribeGlobal(channel, cb, {token})`. Events: `{type: 'hold-opened'|'hold-answered'|'pass'|'demo', ids: string[]}`. On any event the page re-calls `listHolds`. If subscribing fails, poll every 10 s.

## Answer panel (print job)

- `getAnswerPanel({issueKey})` → `{job: {issueKey, status, product, gtin, labelVersion}, label: {ingredients, containsLine, palLine}, holds: HoldDetail[], history: AnswerRow[], scanUrl, canAnswer, enforced}`
  - `HoldDetail`: `HoldRow + {question, ownerReason, ruleHits: RuleHit[], proposedContainsLine, proposedIngredients, beforeIngredients, afterIngredients, labelUpdate?: {issueKey, url, done}}`
- `answerHold({holdId, choice: 'change_label'|'reject'|'not_affected', reason?, containsLine?, precautionary?})` → `{ok, refused?: {reason, citation}, hold: HoldDetail}`. A `change_label` answer whose allergen appears only in `precautionary` is refused.
- `completeLabelUpdate({holdId})` → marks the linked Label update item Done and makes the new label version current, then releases the job.
- `reopenHold({holdId, reason})`

## Change panel (supplier request)

- `getChangePanel({issueKey})` → `{requestKey, status, note, fields: ClaimField[], dropped: {path, value, quote, why}[], diff: {added, removed, unknown}, impact: ImpactRow[], events: {stage, at, summary}[], llm: {model, ms}?}`
  - `ClaimField`: `{path, label, value, quote, span: [start, end] | null, edited?: {by, at}}`
- `confirmExtraction({changeId})`
- `fixField({changeId, path, value})` → re-runs stages 5–8, returns the new panel
- `retryChange({changeId})`

## Glance

- `getGlance({issueKey})` → `{status: 'held'|'clear'|'none', text, scanUrl}`

## Packet check

- `lookupGtin({gtin})` → `{product, labelVersion, recipeText (the recipe as it will be, with open changes applied), declared: string[], openChanges: {allergen, requestKey}[]} | null`
- `savePacketCheck({gtin, issueKey?, ocrText, result, photoKey?})` → `{id}`
- `getUploadUrl()` is not needed: the photo goes through the bridge `objectStore.upload`.

## Results

- `getResults()` → the committed eval JSON files (bundled with the function) plus `{rulesVersion, legacySha1}`
- `rerunOnSite()` → `scoreLabels` output for the site's label versions

## Settings (admin)

- `getSettings()` / `saveSettings(Settings)`: `{market, declareRefinedOils, escalationMinutes, backupOwners: {[line]: accountId}, defaultBackup, trustedSupplierDomains: string[]}`. `getSettings` also returns `names` (display names for those ids) and `lines` (the product lines on file).
- `findPeople({query})` → `{accountId, displayName}[]`: up to 8 people on the site whose name matches, for choosing owners.
- `previewImport({kind, csv})` → `ImportPreview`; `runImport({kind, csv})` → `ImportResult` (admin). `kind` is `ingredients`, `products`, `recipes`, `labels` or `printjobs`; formats in [import-formats.md](import-formats.md).
- `listSynonyms()` / `addSynonym({allergen, term})` / `removeSynonym({id})`. Every change is audited.
- `runSelfTests()` → `{checks: {id, label, state: 'ok'|'warn'|'fail', detail}[]}` (SQL, Assets, Teamwork Graph, validator, LLM)
