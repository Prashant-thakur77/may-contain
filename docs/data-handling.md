# Data handling

What May Contain stores, where, for how long and who can see it; what leaves the app; and which
permissions it asks for. Checked against the code on 15 Dec 2026.

## Stores

| Store | What is in it | How long | Who can read it |
| --- | --- | --- | --- |
| Forge SQL: master data (`supplier`, `ingredient`, `recipe`, `recipe_line`, `product`, `label_version`, `print_job`) | Demo company data (supplier names, codes and QA emails, all `.example`) and data a Jira admin imported from CSV: supplier names, ingredient texts and statements, recipes, products and GTINs, product lines, label texts, label owner account ids, print-job keys. Imported rows carry `-imp-` in their ids | Demo rows: until **Remove demo** or uninstall. Imported rows: until uninstall (Remove demo and **Keep the projects, remove the demo data** leave them) | The app's functions only; people see it through the app's pages and Rovo actions |
| Forge SQL: `label_register` | One row per product: the recorded reason and source for its precautionary ("may contain") line, its claims (for example free-from), the account id of who last changed it, and when | Demo rows: until Remove demo. Rows for imported products: until uninstall | Any user who can open the app (Label check page, precautionary register); written by a coordinator (`savePalEntry`), by the labels import, and by the demo build. Each change is also an `audit` row |
| Forge SQL: `statement_review` | One row per ingredient: the supplier statement date and review-by date, the key of the last reconfirmation request, when it was requested and reconfirmed, the account id of who last changed it | Demo rows: until Remove demo. Rows for imported ingredients: until uninstall | Any user who can open the app (Supplier statements page; the request link is hidden from people who cannot browse its project); written by a coordinator, by the ingredients import, and by the demo build. Each change is also an `audit` row |
| Forge SQL: `label_fix` | Label updates opened from the label check: product, label version, the Label update issue key, the proposed Contains line, the findings (messages, matched words, rule and source), state (`open` or `done`), who opened it, and when it was opened and done | Until Remove demo (all rows when the projects are deleted; rows for demo products when the projects are kept), otherwise until uninstall | Shown on the Label check page to people who can browse the Label update's project; opened and finished by a coordinator, or finished by the Done trigger. Opening and finishing are also `audit` rows |
| Forge SQL: `supplier_change` | Request key, the full note text, the verified extraction, the result (diff, impact, pass reason, edits with the editor's display name), the sender's account id | Until Remove demo or uninstall | As above (change panel) |
| Forge SQL: `hold` | Print job, product, allergen, evidence (supplier's quote, before/after ingredient text, rule hits), owner and backup account ids, state, timestamps | Until Remove demo or uninstall | As above |
| Forge SQL: `packet_check` | GTIN, print job, OCR text (cut at 60,000 characters), verdict JSON, photo key if saved, account id | Until Remove demo or uninstall | As above |
| Forge SQL: `answer`, `change_event`, `audit` (insert-only) | Who answered what and why, with the proposed Contains line (US, CA, ANZ) or the proposed ingredient list with allergens marked `**like this**` (EU, UK, column `new_ingredients`); every pipeline stage summary (including dropped field values and quotes from the note); settings saves, synonym changes, field fixes, confirmations, refused label fixes | **Kept by Remove demo**; until uninstall | As above |
| Forge SQL: `synonym` | Custom allergen synonyms, who added them; removal sets `removed = 1` | Kept by Remove demo | As above |
| KVS | `settings` (market, refined-oil policy, escalation minutes, backup owner account ids per line, default backup, trusted domains); `demo:manifest` (ids of everything the demo created); `demo:state`; `site:cloudId`; `site:url` | `demo:manifest` is deleted by Remove demo; the rest stays until uninstall | App functions |
| Object Store `photos` | A packet photo, only when the user ticks "Save photo (30 days)" and taps Report | 30 days (`ttlSeconds` on the upload URL) | App functions; the key is stored in `packet_check.photo_key` |
| Jira issue property `maycontain.hold` | `{open, allergens, message, updated}`; `message` names the allergen and the person to ask | Lives with the issue | Anyone who can view the issue (it is also indexed for JQL) |
| Jira app fields | "Allergen hold" (e.g. "Peanut: ask {name}"), "Label version" | Lives with the issue | Anyone who can view the issue |
| Jira comments, notifications, issues | Hold, pass, answer, escalation and packet-check comments; Label update issues; a public reply to the supplier on Reject | Jira's own retention | Jira permissions; the Reject reply is public on the request |
| Jira Assets schema "May Contain" | The demo master data as objects (only when the site has Assets) | Until Remove demo deletes the schema | Assets permissions |

The code has no scheduled deletion of SQL rows. Rows stay until Remove demo (for demo rows) or until
the app is uninstalled, after which the platform's rules for app storage apply.

Personal data held: Atlassian account ids (owners, backups, answerers, senders, packet checkers, and whoever
last changed a register row or opened a Label update),
display names copied into `result_json` when someone fixes or confirms a field, free-text answer reasons,
and anything a supplier writes in a note (for example a sender's name or email in a signature). No
customer, consumer or health data is collected.

## Who can see what through the app

| Action | Who the code allows |
| --- | --- |
| Open the global page, Labels on hold, Results, packet check | Any user who can open the app; `listHolds` returns every open hold, read from SQL as the app, not filtered by Jira project permissions |
| Read a panel (`getAnswerPanel`, `getChangePanel`, `getGlance`) | Any user who can invoke the resolver; the issue key comes from the payload when one is given, otherwise from the panel's context |
| Answer, complete a label update, re-open | The hold's owner, its backup, or a Jira admin (stored as `override`) |
| Build or remove the demo, set up the projects for your own data, keep the projects and remove the demo data, add film data, import data (`runImport`), save settings, change synonyms | Jira admins (`isJiraAdmin`, checked as the calling user) |
| Check an import without writing it (`previewImport`), open or finish a label-check Label update, record a precautionary reason, change statement dates, request or record a reconfirmation, check a supplier's reply, request a reconfirmation from a recall, export the audit record | A coordinator: a Jira admin, or anyone who can browse the Label print project (`requireCoordinator`) |
| Read the label check, precautionary register, allergen matrix, questionnaire, supplier statements, recall watch; run the proof check, what-if preview or a pasted recall check | Any user who can open the app; the label check and statements hide issue keys in projects the user cannot browse. These reads create nothing |
| Read settings | Any user (returns backup owner ids and names) |
| Fix a field, confirm an extraction, retry a change | Any user who can invoke the resolver; every fix and confirmation is audited |
| Rovo agent and MCP tools | Anyone who can use the agent or the MCP tools; the four actions are read-only and read SQL as the app |

## What is sent to the model

Stage 3 calls `chat()` from `@forge/llm` (manifest module `llm`). Forge LLM runs inside Atlassian's
platform; the app makes no call to an outside model provider.

**Sent:** a fixed instruction prompt and the note text, wrapped as `Supplier note: <<< … >>>`. The note text
is what stage 2 assembled: the request summary and description, `text/*` attachments under 200 KB, and the
text layer of PDF attachments (up to 5 MB, first 20 pages). If the reply does not validate, one repair
request also sends back the model's own reply and the validation error.

**Never sent:** recipes, ingredient lists, label texts, products or GTINs, other notes, account ids, display
names from Jira, settings, packet photos or OCR text. The model receives no tools and its output can only
fill the extraction fields, which stage 4 checks against the note.

The development-only web trigger also has an `llmAllergens` operation used by Eval 3, which sends batches of
public ingredient lists to the model. It is removed with the web trigger before the production deploy.

The Rovo agent is a separate path: when a person asks it a question, the agent's actions return hold data
(product names, the supplier's quoted words, rule hits, the owner's display name) into that person's Rovo
conversation.

## Packet check

- The camera frames, barcode reading, OCR and allergen rules all run in the browser
  (`static/ui/src/scan/`). The OCR worker, cores, English model and barcode reader are app resources under
  `static/ui/build/ocr/`; nothing is fetched from a CDN.
- The only backend calls are `lookupGtin` (sends the GTIN) and, if the user taps **Report to owner** or
  **Save this check**, `savePacketCheck` (sends the GTIN, print job key, cleaned OCR text and the verdict).
- A photo leaves the device only if the user ticks **Save photo (30 days)** before reporting (the box is
  shown with a "not declared" verdict). The bridge `objectStore.upload` computes a SHA-256 checksum and calls
  the `photoUploadUrls` resolver, which accepts one object of at most 8 MB, creates the key
  `packet/{date}/ph-{uuid}.jpg`, and requests a presigned upload URL with `ttlSeconds` = 30 days and
  `overwrite: false`. If the upload fails or the bridge has no Object Store, only the text is saved and the
  sheet says so.
- The page shows "Photograph the packet only: no people, no screens." No face or person detection runs.
- When a check is reported against a print job, the app adds a Jira comment naming the reporter and the
  allergens not declared, with "(photo saved for 30 days)" if a photo was stored.

## Append-only audit and Remove demo

`answer`, `change_event` and `audit` only ever receive `INSERT`s. `test/audit.test.ts` scans every file under
`src/` and fails on any `UPDATE`, `DELETE FROM` or `TRUNCATE` for these tables. (The development web trigger's
`sql` operation can run any statement; it is removed before production.)

**Remove demo** (`removeDemo` in `src/demo/build.ts`, Jira admins only) deletes, by the ids recorded in
`demo:manifest`:

| Deleted | Kept |
| --- | --- |
| Projects LP and SUP if the app created them (`enableUndo=false`), otherwise only the issues and requests it created and the request type | `answer`, `change_event`, `audit` (by design) |
| The app's workflow scheme, issue type scheme, workflows, statuses and issue types | `synonym` |
| The app fields on the project's screens | Settings, except the builder's account is removed from backup owners |
| The Assets schema, if the app created it (its objects go with it) | `site:cloudId`, `site:url`, `demo:state` (set to "none" with a list of anything that could not be deleted) |
| SQL: every `print_job`, `supplier_change`, `hold`, `packet_check` and `label_fix` row (the projects they belong to are deleted); demo rows of `supplier`, `ingredient`, `recipe`, `recipe_line`, `product`, `label_version`, `label_register` and `statement_review` | Object Store photos, until their 30-day expiry |
| | Imported rows (ids with `-imp-`) of the master data, `label_register` and `statement_review` (in practice Remove demo is refused while any exist, see below) |
| KVS `demo:manifest` | |

Removal does not touch anything the app did not create.

Remove demo is refused, and nothing is deleted, when the site has imported rows (ids with `-imp-` in `supplier`,
`ingredient`, `recipe`, `product` or `label_version`) or print jobs the demo did not create, because deleting the
projects would take those print jobs with them. The Start page then says how many there are and points to **Keep
the projects, remove the demo data**, which removes only the demo.

**Keep the projects, remove the demo data** (`keepProjects`, Jira admins only) deletes the demo's own print jobs,
requests, master data and Assets schema, and keeps the two projects for the site's own data. In SQL it deletes only
demo rows: print jobs, holds, label fixes and packet checks for demo products, the demo's supplier changes, and the
demo rows of the master data, `label_register` and `statement_review`. Imported rows stay. The insert-only tables
are kept as above.

## Realtime payloads

`src/realtime.ts` publishes with `publishGlobal` on two channels, `mc-holds` and `mc-demo`, each message
being `{type, ids, at}`:

| Type | `ids` contain | Sent from |
| --- | --- | --- |
| `hold-opened`, `hold-answered`, `hold-escalated` | Hold ids (`hold-{uuid}`) | Pipeline, answers, reopen, escalation |
| `pass`, `change` | Change ids (`chg-{uuid}`) | Pipeline |
| `demo` | Demo step ids (`service`, `ready`, `removed`, …) | Demo build and removal |

No names, allergens, note text or product data are in a payload. Tokens come from `signRealtimeToken`
(publish for functions, subscribe for the page through the `getRealtimeToken` resolver). On any event the
page calls `listHolds` again through a resolver.

## Permissions

### Scopes

| Scope | Why the code needs it |
| --- | --- |
| `read:jira-work` (impersonation allowed) | Read issues, transitions, changelogs, attachments, fields and workflows; `mypermissions` as the calling user for the admin check |
| `write:jira-work` | Create print jobs and Label update issues, comment, transition, assign, notify, link issues, write `maycontain.hold`, set app field values, write the request description |
| `read:jira-user` (impersonation allowed) | Display names, and account type and active flag for owner picking |
| `manage:jira-configuration` | Create and delete the demo's statuses, workflows (with the validator), issue types, schemes, and screen fields |
| `manage:jira-project` | Create and delete projects SUP and LP |
| `manage:jira-webhook` | No code path that needs it was found (see the note below) |
| `read:servicedesk-request`, `write:servicedesk-request` | Find the service desk, create requests, public reply on Reject |
| `manage:servicedesk-customer` | No code path that needs it was found (see the note below) |
| `read:requesttype:jira-service-management`, `write:requesttype:jira-service-management` | List, create and delete the "Supplier change" request type |
| `read:servicedesk:jira-service-management` | Service desk lookup and the Assets workspace id (`/rest/servicedeskapi/assets/workspace`) |
| `read/write:cmdb-schema`, `read/write:cmdb-type`, `read/write:cmdb-attribute`, `read/write:cmdb-object`, `read:cmdb-config`, `delete:cmdb-schema` | Create the demo schema, object types, attributes and objects; AQL reads for the hourly sync; reference types; delete the schema on removal |
| `delete:cmdb-object:jira` | No direct call; objects are removed with the schema |
| `read:graph:issue:jira`, `read:graph:project:jira`, `read:graph:user:atlassian` (impersonation allowed) | Teamwork Graph queries for owner picking and escalation, run as a person |
| `storage:app` | KVS, Forge SQL and Object Store |

Note: `manage:jira-webhook`, `manage:servicedesk-customer` and `delete:cmdb-object:jira` have no matching
call in `src/`. They are candidates for removal before the production deploy; removing a scope changes the
app's permissions, so it should be tested on a fresh install.

### Content security

`permissions.content.scripts: ['unsafe-eval', 'blob:']` lets the OCR and barcode WebAssembly cores and their
worker run. `permissions.content.styles: ['unsafe-inline']` allows the one `<style>` element the UI injects
(`static/ui/src/styles.ts`).

### No outside egress

The manifest has no `permissions.external` section and no `remotes`. All Jira, Assets and Teamwork Graph
calls go through `@forge/api` to Atlassian; the model call goes through Forge LLM. The UI loads only its own
resources; the packet-check Playwright spec (`static/ui/tests/scan.spec.ts`) fails if any request leaves the
page's origin. The recall watch reads FDA recalls from `src/generated/recalls.json`, which
`scripts/recall-snapshot.mjs` fetches on a developer's machine before each release; the app never calls
openFDA. The eval scripts that fetch public data (for example `eval/eval5_fetch_openfda.ts`) run on a
developer's machine, not in the app.

## Runs on Atlassian

`npx forge eligibility -e development` on 15 Dec 2026 reported that version 4.6.0 deployed to development is
**not eligible**, for one reason: "App is using a webtrigger module that can egress data". That module is
`mc-dev`, the development-only web trigger, which is removed before the production deploy. The production
version's eligibility has not been checked yet.
