# Spikes

Run on 14 Dec 2026 against the development environment on a Forge demo site
(`forge site provision`, Jira + JSM + Assets). Calls went through the dev-only web trigger
(`src/dev.ts`, removed before production) as the app user unless noted.

## S9: What does a fresh developer site have? (PASS)

- `forge site provision` creates a demo site with **Jira, Jira Service Management, Jira Customer Service and Product Discovery** licences, an **Assets workspace** (`GET /rest/servicedeskapi/assets/workspace` returns one id) and 25 sample projects (11 service desks).
- The app user (`asApp()`) holds **Administer Jira** (`GET /rest/api/3/mypermissions?permissions=ADMINISTER`).
- Project keys `SUP` and `LP` were free; `MC` was taken, so the demo never uses it.
- A judge's free site may lack Assets: the builder checks the workspace endpoint and falls back to SQL-only master data (designed in PLAN.md).

## S7: JSM from the app (PARTIAL PASS, fallback used for one step)

| Call | Result |
| --- | --- |
| `POST /rest/api/3/project` with `projectTypeKey: service_desk`, `projectTemplateKey: com.atlassian.servicedesk:simplified-external-service-desk` | **201**, company-managed service project `SUP` |
| Same with `simplified-general-service-desk-it`, `general-service-desk`, `simplified-blank-project-*` | 400 "template does not exist" |
| `POST /rest/servicedeskapi/servicedesk/{id}/requesttype` without header | 412 "experimental API" |
| Same with `X-ExperimentalApi: opt-in`, body `{name, description, helpText, issueTypeId}` | **201** |
| Same with `groupIds` in the body | 400 invalid payload: there is no API to put a request type in a portal group |
| `POST /rest/servicedeskapi/request` with `description` | 400: a new request type has only Summary |
| `POST /rest/servicedeskapi/request` with summary only, then `PUT /rest/api/3/issue/{key}` with an ADF description | **201 / 204**: works |

**Fallback chosen.** The demo builder creates the project and the request type. In-app sends create the
request with the summary and then write the note into the description. Showing "Supplier change" on the
customer portal (and connecting the email channel) is one manual step in project settings; the Start page
says so with exact clicks. The in-app path never depends on it.

## S1: Validator attached by the app (PASS)

- `POST /rest/api/3/workflows/create` (scope `GLOBAL`) creates the statuses Draft, Ready, On hold, Sent to print, Printed plus the label-update workflow in one call. Existing global statuses with the same name are reused by id.
- The "Send to print" transition carries `{ruleKey: 'forge:expression-validator', parameters: {key: 'ari:cloud:ecosystem::extension/{appId}/{envId}/static/mc-print-gate', config: '{}', id, disabled: 'false', tag: ''}}`.
- Issue types "Print job" and "Label update", an issue type scheme and a workflow scheme are created by the app; `POST /rest/api/3/project` with `projectTypeKey: business`, `issueTypeScheme` and `workflowScheme` (no template) gives a **company-managed** project `LP`.
- With the issue property `maycontain.hold = {open: 1, message: "May Contain: 1 open question on Peanut. Ask: …"}`, `POST /transitions` to "Send to print" returns **400 with that exact message** (the expression returns the property's message string). With `open: 0` the same call succeeds and the job moves to Sent to print.
- "Send to print" is also offered from On hold, so a person who tries it sees the block and its reason rather than a missing button.
- Team-managed projects were not needed: the demo makes its own company-managed project.

## S2: Assets (PASS on this site)

- `GET /jsm/assets/workspace/{wid}/v1/objectschema/list` as app: 200.
- `POST …/objectschema/create` as app: **201**. The schema the app creates is usable by the app without any role grant: object types (`POST …/objecttype/create`), attributes (`POST …/objecttypeattribute/{typeId}`), objects (`POST …/object/create`) and `POST …/object/aql` all succeed as app.
- So the role-grant step from PLAN.md is only needed when an admin wants May Contain to read a schema it did not create. The admin page still checks access and falls back to SQL-only mode on any failure.

## S8: @forge/llm extraction (PASS)

The 8 sample notes in `src/shared/catalog.ts` were run through `extractWithModel` and the quote check:

| Model | Correct kind + item + ingredients | Fields dropped by the quote check | Latency |
| --- | --- | --- | --- |
| claude-haiku-5-5 | 8 / 8 (incl. the prompt-injection note, read as the CAL-441 swap only) | 0 | 2.0 to 6.2 s, about 4 s typical |
| claude-sonnet-5-5 | peanut note correct | 0 | 7.5 s |
| pattern reader (fallback, no model) | 8 / 8 on these phrasings | 0 | under 40 ms |

Haiku used about 650 input and 1,000 output tokens per note. **Choice:** Haiku 5.5 by default, Sonnet 5.5 only
for notes over 2,000 characters (as planned). The pattern reader runs when the model fails or its output
does not validate after one repair attempt, so the pipeline never stops on an LLM outage. The full model
comparison over many notes is Eval 4 (`eval/extraction/`), not this spike: a web trigger call stops at 25 s.

## S6: Teamwork Graph (PARTIAL PASS, fallback used for ranking)

- `api.asUser(accountId).requestTeamworkGraph(query, variables, operationName)` works with offline impersonation once `allowImpersonation: true` is set on the graph read scopes. The operation name must look like `company_operation` (we use `maycontain_*`).
- Curated queries return data: comments on given work items (`jiraWorkItemComments`), a user's recent work items (`atlassianUserWorkItems`) and teammates.
- `cypherQuery` is restricted on this site, so the persisted Cypher from the plan is not registered.
- **Fallback in use:** the curated queries plus the Jira changelog (approvals, edits) feed the plan's scoring formula (3 approved, 2 edited, 1 commented, 1 teammate, -5 inactive). The explanation line says whether a signal came from the graph or from history.

## S3: Realtime from a consumer (PASS for publish, page check pending)

- `publishGlobal` from the change consumer succeeds, and the token from `signRealtimeToken` is accepted by the page's `subscribeGlobal` in the build.
- While subscribed, the page also refetches every 30 s, so a hold appears even if a live event is missed. If subscribing fails, it polls every 10 s instead.
- Still to confirm by eye on the real page: the time from hold to the row appearing.

## S4 and S5: Camera, OCR and photo upload (PASS in headless Chromium; phones untested)

- The scan route reads the sample card from a fake camera stream: barcode in about 0.45 s, OCR in 1.3 to 1.7 s, verdict in about 2.8 s (docs/packet-check.md).
- Photo upload uses the bridge `objectStore.upload` with the `photoUploadUrls` resolver (SHA-256 checksum, 30-day expiry). It has not yet been run from a phone inside Jira.
- If the camera or the upload is blocked, the page falls back to upload-a-photo, paste text and save-text-only.

## S10: Fresh install (PASS on the development site; second site not run)

- `forge site provision` creates one developer site per account at a time, so a second site was not used.
- **Instead, 15 Dec 2026:** Remove demo, `forge uninstall`, `forge install`, a new development trigger URL, then `python3 eval/judge_path.py --build`: build 69 s, peanut hold in 15.5 s, Send to print blocked with the owner's name, "may contain" refused, Label update releases the job, harmless note passes with a reason, Rovo lists holds only for the caller. 8 of 8 steps.
- **Found and fixed on the way:** Jira deletes a large project in the background and answers 403 "You cannot delete this project" until it is gone. Remove demo now waits for each project to disappear, then deletes the schemes and workflows Jira generated for it (it keeps a list in the manifest), and keeps its record if anything is left so a second click finishes.
- Still worth doing once before submission: install the production deployment on a second, clean site and run the same path.

## Release builds

- The development web trigger `mc-dev` keeps the app out of Runs on Atlassian. `scripts/deploy-release.mjs` deploys staging and production from a copy of the manifest without it, then runs `forge eligibility`. Staging, 15 Dec 2026: eligible.
- The trigger code also refuses any call outside the development environment, and the soak test's notification switch is honoured only there.

## S11: Coordinator registers (fallbacks chosen)

- **Downloads and printing from the Custom UI iframe.** A Blob download link may be blocked by the browser inside the Jira iframe, and `window.print()` prints the whole Jira page. Each register therefore offers Download CSV, Copy CSV (clipboard) and a "Printable page": a self-contained HTML file with no scripts that the coordinator opens and prints.
- **CSV import writes Forge SQL only.** Imported ingredients, products, recipes and labels go to the same SQL tables the demo builder fills; they are not written to Assets (the demo's Assets schema is a showcase and its hourly sync only copies statements back). Remove demo clears these tables, imported rows included.
- **Supplier replies to a reconfirmation request.** No comment trigger was added. The coordinator presses "Check the reply" on the Supplier statements page: the latest comment not written by an app (or pasted text) goes through the normal intake on the same request.
