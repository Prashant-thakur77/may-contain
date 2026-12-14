# R8. Forge verification for May Contain, as of 14 Dec 2026

How to read this: every item was checked on developer.atlassian.com (DAC) on 14 Dec 2026 unless tagged. `[INFER]` = my reasoning from the docs; test it. `[UNVERIFIED]` = page not opened or docs silent. `[T]` = search-result title only. `[r5]` = carried from r5.md, not re-opened. 70 web calls used (the cap).
DAC = https://developer.atlassian.com . F = DAC/platform/forge . M = F/manifest-reference/modules .

## 0. Changes to the brief (read first)

| Brief says | Docs say |
|---|---|
| Workflow validator "blocks Send to print" | `jira:workflowValidator` is **Preview**. Function OR expression. Company-managed by default; team-managed only if you add `projectTypes`. The app CAN attach it to a transition itself through `POST /rest/api/3/workflows/update` (ruleKey `forge:expression-validator`). |
| "JSM request created" event | **There is no JSM request-created event.** A JSM request is a Jira issue: use `avi:jira:created:issue` + a filter expression. JSM events cover only request-type / request-type-group / service-desk lifecycle. |
| Trigger reacts at once | **Trigger events can take up to 3 minutes to arrive** (platform queue). Demo must not wait on it live, or must start the job from your own UI/resolver instead. |
| Realtime updates the global page from the async job | `publish()` **does not work from async events or web triggers**. Use `publishGlobal()` + `subscribeGlobal()` (optionally a `signRealtimeToken` token). Contextual `subscribe()` only hears the same module on the same issue. |
| Teamwork Graph "who worked on this Jira issue" | **No curated query returns users for a Jira work item.** Curated user queries exist for Confluence pages (`confluencePageContributors`, `confluencePageCreator`, `confluencePageOwners`) and for teams. Issue -> people needs a **persisted Cypher** query (registered per app ID). |
| Assets read by the app | Works with `asApp()` **only after an Assets admin adds the app to a schema/object-type role** (doc dated 5 Aug 2026). Or use offline impersonation `asUser(accountId)` with `allowImpersonation: true`. Assets is **not on Free**; Standard includes it (Service Collection 5,000 objects; Jira Standard 1,000, single-site, rolling out). |
| CSP `wasm-unsafe-eval` | **Not an allowed value.** Allowed `permissions.content.scripts`: `unsafe-inline`, `unsafe-hashes`, `unsafe-eval`, `blob:`, sha hashes. Use `unsafe-eval` for WASM. |
| Phone opens Custom UI page in the Jira mobile app | Jira iOS/Android render only **issue glance, issue context, right context web panel** (page updated 13 Dec 2026). A global page will NOT show in the mobile app. Phone flow = mobile browser. |
| `global:ui` for the "Labels on hold" page | `global:ui` is Preview and **UI Kit only** (Custom UI only via `Frame`). For a Custom UI page use `jira:globalPage` (one per app) or new **`global:fullPage` (Preview)**. |
| rovo:agent assignable to work items | `rovo:agent` page lists only: bridge `rovo` API, Rovo Chat side panel (Jira+Confluence), `/ai` in editors, Automation. Assignment = `rovo:agentConnector` [r5]. |
| Forge CLI interactive | From CLI 16.x, **non-interactive mode turns on automatically when Claude Code runs the CLI**; commands fail with `MISSING_INPUT` instead of prompting. Pass all flags. |

---

## 1. Manifest skeleton

Docs: F/manifest-reference/ (9 Dec 2026), F/manifest-reference/permissions/ (16 Sep 2026)

- Required top level: `app`, `modules`, `permissions`. Manifest max **200 KB**.
- `app.runtime.name` (required): **`nodejs26.x` (recommended, CLI 16.1.0+)**, `nodejs24.x`, `nodejs22.x`. `architecture`: `arm64` | `x86_64` (default). `memoryMB` 128-1,024, default 512.
- `app.rovo` (status GA field, "Conditional"): **required when the manifest has `rovo:skill` or `rovo:mcp`; deploys blocked from 5 Jan 2027 without it.**
  - `tag` string, required, **<= 8 chars**; prefixed to skill names as `<tag>-<skill-name>`.
  - `description` string, required, **<= 100 chars**.
  - `keywords` string[], required, **combined length <= 50 chars**.
- `app.licensing.enabled` (optional). Leave it OUT on the copy you share by link (see 12).
- `app.compatibility` (optional) for multi-app / global apps (see `global:fullPage`).

```yaml
app:
  id: "ari:cloud:ecosystem::app/<uuid>"
  runtime:
    name: nodejs26.x
  rovo:
    tag: maycont          # <= 8 chars
    description: Holds allergen label print jobs until supplier changes are answered   # <= 100
    keywords:             # all together <= 50 chars
      - allergen
      - label-hold
      - supplier
permissions:
  scopes:
    - read:jira-work
    - write:jira-work
    - manage:jira-configuration
  content:
    scripts:
      - "unsafe-eval"     # WASM compile (Tesseract.js / zxing-wasm) [INFER: no wasm-unsafe-eval option exists]
      - "blob:"           # workers from blob URLs [INFER]
    styles:
      - "unsafe-inline"
  external:
    images:
      - address: "https://<object-store-presigned-host>"   # [UNVERIFIED host]
```

- `permissions.scopes` can be a **map** for offline user impersonation (needed to act as a user from a trigger/consumer/scheduled trigger):
```yaml
permissions:
  scopes:
    read:cmdb-object:jira:
      allowImpersonation: true
    write:jira-work: {}
```
- `permissions.content.styles`: only `unsafe-inline`.
- `permissions.external`: `fetch.backend`, `fetch.client`, `fonts`, `styles`, `frames`, `images`, `media`, `scripts`; entries are string | `{address, category: analytics, inScopeEUD}` | `{remote: key}` (remote only for fetch). Any non-analytics egress can cost Runs on Atlassian.
- `permissions.sandbox: ["allow-storage-access-by-user-activation"]` is the only extra sandbox value.
- Popups from Custom UI need `external.fetch.client: [{address: "*"}]` (adds `allow-popups`).
- Gotchas: Tesseract.js normally downloads `traineddata` and its worker/core from a CDN; that needs `external.fetch.client`/`scripts` entries and breaks the no-egress story. **Bundle worker, core wasm and language data as Custom UI resources** [INFER]. No `worker-src` option is documented; workers fall back to `script-src`, so `blob:` covers blob workers [INFER].

## 2. UI modules and bridge

| Module | Status | Doc | Key facts |
|---|---|---|---|
| `jira:issuePanel` | no label (GA) | M/jira-issue-panel/ (9 Oct 2026) | required `key`, `title`, `icon`; `resource` for Custom UI; `render: native` = UI Kit. Shown above Activity. **Only users who can EDIT the issue see the add-panel button.** `allowMultiple` (max 5). `unlicensedAccess`: unlicensed, customer, anonymous. Can be a dynamic module. |
| `jira:globalPage` | GA | M/jira-global-page/ (5 Nov 2026) | **One per app** (second entry fails deploy). URL `/jira/apps/{appId}/{envId}`. `layout`: Custom UI `native`/`blank`; UI Kit `native`/`basic`. `pages` or `sections` subpages; route with `view.createHistory()`. `unlicensedAccess`: unlicensed, anonymous (no `customer`). |
| `jira:projectPage` | GA | M/jira-project-page/ (22 Sep 2026) | In JSM it sits in the project left nav. Subpages Custom UI only. No unlicensed access. |
| `jira:issueContext` | GA | M/jira-issue-context/ (9 Oct 2026) | required `title`, `description`, `label`; optional `status` badge/lozenge/icon, `dynamicProperties`. **Shown by default in Jira mobile apps** (only module of the three in this table that is). |
| `jira:adminPage` | GA | M/jira-admin-page/ (22 Sep 2026) | `useAsConfig: true` / `useAsGetStarted: true` create Configure / Get started pages (one each, no subpages there). Good home for "Load demo factory" and "Grant Assets role" checklist. |
| `global:ui` | **Preview** | F/global-ui/ (2 Nov 2026) | **UI Kit only**; Custom UI through `Frame`. App switcher entry + own sidebar. |
| `global:fullPage` | **Preview** | M/global-full-page/ (2 Nov 2026) | Whole browser page, no Atlassian nav, UI Kit or Custom UI; required `key`, `resource`, `routePrefix` (`^[a-z0-9\-]+$`). No nav entry: reach it by URL/link; navigate with `router.navigate({ target: "module", moduleKey })`. Unlicensed access not documented [UNVERIFIED]. Candidate for the QR phone page. |

```yaml
modules:
  jira:issuePanel:
    - key: mc-answer-panel
      resource: answer-ui
      resolver:
        function: resolver
      title: May Contain
      icon: resource:answer-ui;icon.svg
  jira:globalPage:
    - key: mc-labels-on-hold
      resource: hold-ui
      resolver:
        function: resolver
      title: Labels on hold
      layout: blank
      pages:
        - title: Labels on hold
          route: hold
        - title: Scan a packet
          route: scan
  global:fullPage:            # optional phone page
    - key: mc-scan
      resource: scan-ui
      routePrefix: may-contain-scan
      resolver:
        function: resolver
      title: Scan a packet
  jira:adminPage:
    - key: mc-config
      resource: admin-ui
      resolver:
        function: resolver
      title: May Contain setup
      useAsConfig: true
  function:
    - key: resolver
      handler: index.handler
resources:
  - key: answer-ui
    path: static/answer/build
  - key: hold-ui
    path: static/hold/build
  - key: scan-ui
    path: static/scan/build
  - key: admin-ui
    path: static/admin/build
```
- Bridge: `view.getContext()` (Custom UI) / `useProductContext` (UI Kit) give `extension.issue.{id,key,type,typeId}`, `extension.project.{id,key,type}`, `location`. `router.navigate({ target: "module", moduleKey })` is shown on F/jira-full-page-modules/. `invoke` and `router.open` pages not re-opened [UNVERIFIED this round; long-standing APIs].
- UI calls from the frontend stop at 25 s [r5]; async events page also says "Forge function maximum of 25 seconds" for such calls.
- Sample: F/example-apps-jira/ (todo-app-custom-ui = issue panel + resolver).

## 3. Workflow rules

Docs: M/jira-workflow-validator/ (1 Dec 2026), M/jira-workflow-post-function/ (13 Jan 2026), M/jira-workflow-condition/ (26 Oct 2026), DAC/cloud/jira/platform/rest/v3/api-group-workflows/

- **All three are Preview.** Module keys: `jira:workflowValidator`, `jira:workflowPostFunction`, `jira:workflowCondition`.
- Validator: required `key`, `name`, `description`, and exactly one of `function` | `expression`. Optional `errorMessage` (string | i18n | `{expression}`), `projectTypes`, `configurationDescription`, `create`/`edit`/`view` resources (Custom UI only for config; UI Kit config not supported), `resolver`.
- `projectTypes: ['company-managed', 'team-managed']` enables both. **Default is company-managed only.**
- Expression validator: returns boolean, or a **string = error message**. Context vars: `user`, `issue` (includes transition-screen edits), `originalIssue`, `project`, `transition`, `workflow`, `config`; JSM adds `customerRequest`, `serviceDesk`. Errors or non-boolean => false (+ `avi:jira:failed:expression` event). App uninstalled => validator fails (blocks).
- Function validator: receives `{issue:{id,key}, configuration, context:{cloudId}, user:{accountId}, transition:{from,to}, modifiedFields}`; returns `{ result: boolean, errorMessage }`. `modifiedFields` needs `read:jira-work`. Function timeout not stated on page [UNVERIFIED].
- Condition: **expression only** (no function); hides the transition button.
- Post function: `function` or `endpoint`; runs after transition; order not guaranteed; retries like product events (return `InvocationError`).

```yaml
modules:
  jira:workflowValidator:
    - key: mc-print-gate
      name: May Contain - no open supplier question
      description: Blocks Send to print while a supplier-change question is open.
      expression: "issue.properties['may-contain'] == null || issue.properties['may-contain'].openQuestion != true"   # [INFER] entity-property read in Jira expressions; test it
      errorMessage: "Held by May Contain: a supplier change is waiting for an answer."
      projectTypes: ['company-managed', 'team-managed']
permissions:
  scopes:
    - manage:jira-configuration
    - read:jira-work
```
- **App can attach the rule itself.** Workflow rule JSON (from the REST page):
```json
{ "ruleKey": "forge:expression-validator",
  "parameters": {
    "key": "ari:cloud:ecosystem::extension/{appId}/{environmentId}/static/{moduleKey}",
    "config": "{}", "id": "<uuid>", "disabled": "false", "tag": "" } }
```
  ruleKeys: validator `forge:expression-validator`, condition `forge:expression-condition`, post function `forge:workflow-post-function`. Endpoints: `POST /rest/api/3/workflows/create` (Bulk create; scope classic `manage:jira-configuration` or granular `write:workflow:jira`; needs Administer Jira, or Administer project for project-scoped), `POST /rest/api/3/workflows/update` (Bulk update), validate endpoints exist. Whether a **function** validator also uses `forge:expression-validator` is not stated [UNVERIFIED]. Prefer expression + issue property (no cold start, no function timeout).
- Gotcha: if the work item property is written by the async job, the gate is only as fresh as that write. Write `openQuestion: true` synchronously when the hold starts.

## 4. Triggers, async jobs, scheduled, web trigger

Docs: M/trigger/ (9 Oct 2026), F/events-reference/jira/, F/events-reference/jira-service-management/ (7 Sep 2026), F/runtime-reference/async-events-api/ (1 Sep 2026), M/consumer/ (3 Apr 2026), M/scheduled-trigger/ (17 Jun 2026)

- `trigger`: `key`, `function` (or `endpoint`), `events` (required), `filter` {`appIsLicensed`, `ignoreSelf`, `expression`, `onError`: IGNORE_AND_LOG default | IGNORE | RECEIVE_AND_LOG | RECEIVE}, `payload.include.propertyPaths` (entity property values into payload).
- **Delivery delay up to 3 minutes** (documented platform behaviour).
- Jira issue events: `avi:jira:created:issue`, `updated`, `deleted`, `assigned`, `viewed`, `mentioned:issue`; comments `avi:jira:commented:issue`. Scope `read:jira-work`. Payload has `selfGenerated`; custom fields included only if <= 25 KB (`customFieldsStatus`).
- JSM events (scope granular `read:requesttype:jira-service-management` / `read:servicedesk:jira-service-management`, classic `manage:jira-configuration`): `avi:jsm-entity:{created|updated|deleted}:request-type`, `...:request-type-group`, `...:service-desk`. **No request-created event.**
```yaml
modules:
  trigger:
    - key: mc-on-request
      function: onRequest
      events:
        - avi:jira:created:issue
      filter:
        ignoreSelf: true
        expression: "event.issue.fields.project.key == 'SUP'"   # [INFER] filter syntax; see 'Filtering by entity properties' page, not opened
  consumer:
    - key: mc-walk-consumer
      queue: mc-walk
      function: walkJob
  scheduledTrigger:
    - key: mc-resync
      function: resync
      interval: hour          # fiveMinute | hour | day | week
  function:
    - key: onRequest
      handler: index.onRequest
    - key: walkJob
      handler: jobs.walk
      timeoutSeconds: 900
    - key: resync
      handler: jobs.resync
      timeoutSeconds: 900
```
- `@forge/events` v2: `new Queue({ key: 'mc-walk' })`; `await queue.push({ body: {...}, delayInSeconds?, concurrency?: {key, limit} })`. Body wrapper is mandatory (plain object throws "Event body must be an object."). Consumer `export async function handler(event, context)`, data on `event.body` (no `event.payload`). v1 `resolver:` form deprecated.
- Limits: **50 events per push, 200 KB combined**; delay up to 15 min; consumer `timeoutSeconds` up to **900**; default 55 s. [r5] 500 events/min, 100 KB for long jobs.
- Scheduled triggers: **max 5 per app**; start ~5 min after deploy; any change resets all schedules; **no user context**; errors not retried; possible duplicate runs; spread across the interval per installation.
- Web trigger: 55 s [r5], page fetched not read in detail.

## 5. JSM setup from an app

Docs: DAC/cloud/jira/service-desk/rest/api-group-servicedesk/ , api-group-requesttype/ , api-group-assets/ ; F/access-to-forge-apps-for-unlicensed-users/ (5 Nov 2026)

- **Create request type**: `POST /rest/servicedeskapi/servicedesk/{serviceDeskId}/requesttype` body `{name, description, helpText, issueTypeId}`. **Experimental.** Needs **service desk administrator**; scopes `read:requesttype:jira-service-management`, `write:requesttype:jira-service-management`. Created type gets headset icon and **no request type group, so it is NOT visible on the portal** until an admin adds it to a group in project settings. For team-managed JSM projects create an issue type instead.
  - Gotcha: app user is not a service desk admin => call `asUser()` from the admin page while an admin is logged in [INFER].
- **Create service desk/project**: no endpoint in the JSM API group. Needs Jira platform project create with a JSM template [UNVERIFIED, not opened]. Safer: ask the judge to create a JSM project from the template, or ship the "Load demo factory" button that only needs an existing JSM project.
- **Email channel**: no REST endpoint found [UNVERIFIED]; admin connects it in project settings. KB titles say email needs a request type whose required fields are email-compatible ("No suitable request type for the email channel") [T] https://support.atlassian.com/jira/kb/no-suitable-request-type-for-the-email-channel-error-in-jira-service/ . Make "Supplier change" have only Summary + Description required.
- JSM modules (prefix `jiraServiceManagement:`): portalHeader, portalSubheader, portalFooter, portalRequestCreatePropertyPanel, portalRequestDetail, portalRequestDetailPanel, portalRequestViewAction, portalProfilePanel, portalUserMenuAction, queuePage, organizationPanel, assetsImportType.
- Portal users and app UI (`unlicensedAccess`):
  | Module | unlicensed | customer | anonymous |
  |---|---|---|---|
  | portalRequestDetail, DetailPanel, ProfilePanel, UserMenuAction, RequestViewAction | yes | yes | no |
  | portalHeader, Subheader, Footer, RequestCreatePropertyPanel | yes | yes | yes |
  | queuePage, organizationPanel, assetsImportType | no | no | no |
  | jira:issuePanel / customField / customFieldType (agent view) | yes | - | yes |
  | jira:globalPage, issuePanel, customField(Type), uiModifications (Jira) | yes | - | yes |
- `asUser()` only for JSM customers; others `asApp()` (filter server-side). Anonymous `accountId === 'unidentified'`. Opt-in changes cached up to 5 min. **Distribution must be Sharing (or Sharing within organization) or portal users cannot use the app.**

## 6. Assets

Docs: DAC/cloud/assets/ (Feb 2023), DAC/cloud/assets/rest/api-group-object/ , -aql/ , -objectschema/ , -objecttype/ , -objecttypeattribute/ , DAC/cloud/assets/assets-rest-api-guide/grant-roles-to-forge-apps-using-2lo/ (5 Aug 2026), .../scopes-for-oauth-2-3LO-and-forge-apps/ (7 Nov 2025), https://www.atlassian.com/licensing/assets (fetched 14 Dec 2026)

- **workspaceId**: `GET /rest/servicedeskapi/assets/workspace` (scope `read:servicedesk-request`; Connect apps cannot use it; Forge can).
- Base URL: `https://api.atlassian.com/ex/jira/{cloudId}/jsm/assets/workspace/{workspaceId}/v1/...` for OAuth. In Forge `requestJira` the `/ex/jira/{cloudId}` prefix is not required, so: `api.asApp().requestJira(route\`/jsm/assets/workspace/${wid}/v1/object/aql\`, {...})` [INFER exact path from that sentence; test].
- **AQL search**: `POST /object/aql` body `{ "qlQuery": "objectType = Ingredient AND ..." }`, query params `startAt`, `maxResults`, `includeAttributes`. Scope `read:cmdb-object:jira`. Count: `POST /object/aql/totalcount`. **`GET /aql/objects` is deprecated and blocked for Forge/OAuth apps.**
- Create: `POST /objectschema/create` (`write:cmdb-schema:jira`), `POST /objecttype/create` (`write:cmdb-type:jira`), `POST /objecttypeattribute/{objectTypeId}` (`write:cmdb-attribute:jira`), `POST /object/create` (`write:cmdb-object:jira`), `PUT /object/{id}`.
- Scope family: `read|write|delete:cmdb-object|cmdb-schema|cmdb-type|cmdb-attribute:jira`, `read:cmdb-icon:jira`, `read|write:cmdb-config:jira`, `import:import-configuration:cmdb`. `forge lint --fix` adds scopes.
- **asApp works, but only after an Assets admin adds the app to a role** (Assets > Schemas > schema > Schema configuration > Roles > Apps field; or per object type). Reading/editing objects = Users role; changing attributes/types = Developers role or more. Missing role => auth failure even with correct scopes. Whether an app can create a schema and then hold rights on it is not stated [UNVERIFIED] => create the schema with `asUser()` from the admin page, then show a checklist step "add May Contain to the Users role".
- Alternative: offline impersonation `asUser(accountId)` from the consumer with `allowImpersonation: true` on the cmdb scopes [INFER; impersonation documented on permissions page].
- 3xx redirects from Assets are not followed in Forge; use `redirect: 'manual'` and re-request the `Location` path (documented).
- Rate limit: most endpoints 1,000 req/min per instance, 10,000 total.
- **Plans (Dec 2026)**: Service Collection/JSM Standard 5,000 objects, Premium 50,000, Enterprise 500,000; **Free not listed**. Jira Standard/Premium/Enterprise 1,000 objects, single-site orgs, GA 1 Sep 2026, "currently being rolled out"; multi-site next year. The DAC page still says "Premium and Enterprise only" (dated 2023, stale). Whether `forge site provision` developer sites include Assets: [UNVERIFIED]. Keep the Forge SQL copy so the demo works with no Assets.

## 7. Storage and Realtime

| Service | Status | Manifest | Limits | Doc |
|---|---|---|---|---|
| Forge SQL | no label (GA) | `sql: [{key: main, engine: mysql}]` (major version) | per install 1 GiB prod / 256 MiB staging / 128 MiB dev; 200 tables; 150 DML/s; 25 DDL/min; row 6 MiB; 62.5 s query time per minute; per query 16 MiB mem, 1 MiB request, 4 MiB response; SELECT 5 s, DML 10 s, DDL 20 s. No foreign keys; one statement per call; restricted SQL -> `SQL_POLICY_VIOLATION` | F/storage-reference/sql/ (25 Nov 2026), F/limits-sql/, M/sql/ |
| KVS / custom entities | no label | `app.storage.entities` | 240 KiB value etc. [r5] | not re-opened |
| Object Store | **GA 10 Dec 2026** | `objectStore: [{key: fos, storageClass: standard}]` (major version) | 1 GB/object, 5,000 req/min, 1,000 presigned URL req/s, request payload 1 kB, URLs valid 1 h. Not on Bitbucket. | F/storage-reference/object-store/, M/object-store/, F/limits-object-store/ |
| Realtime | no label ("Changes from EAP"); Jira + Confluence | none | 50 ops/s per installation (3,000/min), payload 1 MB | F/realtime/, F/limits-realtime/ |

- SQL migrations (F/storage-reference/sql-api-schema/):
```js
import { migrationRunner } from '@forge/sql';   // page also shows `import migrationRunner from '@forge/sql'` - docs disagree; check the package
const createDBobjects = migrationRunner
  .enqueue('v001_create_suppliers', CREATE_SUPPLIERS)
  .enqueue('v002_create_labels', CREATE_LABELS);
export const runMigration = async () => { await createDBobjects.run(); };
```
  Run from a consumer (recommended, 900 s) pushed by a trigger on `avi:forge:installed:app` / `avi:forge:upgraded:app`. **`upgraded` fires only on major versions**: add a scheduled trigger to apply minor-release migrations. Only one migrationRunner invocation per app. Query API (`sql.prepare/executeRaw`) not opened [UNVERIFIED names].
- Object Store backend `@forge/object-store` (`import fos from '@forge/object-store'`): `fos.createUploadUrl(body)` (PUT), `createPublicUploadUrl`, `createDownloadUrl`, `createPublicDownloadUrl`, `cdn` option. Frontend: **`objectStore` bridge methods `upload`, `download`, `get`, `deleteObjects`** ("you must use the available frontend components"). **Since 10 Dec 2026 uploads must use base64 SHA-256 checksum with `checksumType: 'SHA256'`**; SHA1/CRC32/CRC32C rejected (400 `CHECKSUM_TYPE_UNSUPPORTED`). Bridge `upload` signature not opened [UNVERIFIED].
- Realtime:
  - Frontend `import { realtime } from '@forge/bridge'`: `realtime.subscribe(channel, cb, {replaySeconds, token, contextOverrides})`, `realtime.subscribeGlobal(...)`, publish from frontend too.
  - Backend `import { publish, publishGlobal, signRealtimeToken } from '@forge/realtime'`. `publish` events reach only `subscribe`; `publishGlobal` only `subscribeGlobal`.
  - **`publish()` is only for functions invoked from the frontend; not available in async events or web triggers. Use `publishGlobal` from the consumer.** Global channels skip product-permission scoping: sign a token (`signRealtimeToken(channel, claims, ['subscribe'])`) and keep payloads to ids/counts.
  - `eventId` is null when nobody is subscribed. `contextOverrides`: Jira `board|issue|project`.

## 8. Forge LLMs (`@forge/llm`)

Docs: F/runtime-reference/forge-llms-api/ (23 Jul 2026), -api-reference/ (17 Nov 2026), -models/ (23 Nov 2026), -api-pricing/ (17 Nov 2026), F/limits-llm/ (30 Sep 2026), M/llm/

- Status: no Preview/EAP label. Keeps Runs on Atlassian.
- Manifest (one per app; **adding it = major version + admin approval**; not on by default; lint fails without it):
```yaml
modules:
  llm:
    - key: main-llm
      model:
        - claude
```
- API: `list()`, `chat(prompt)`, `stream(prompt)` (`for await`, then `close()`). Request `{model, messages[{role: system|user|assistant|tool, content}], temperature?, top_p?, max_completion_tokens?, tools?[{type:'function', function:{name, description, parameters}}], tool_choice?: 'auto'|'none'|'required'|{type:'function',function:{name}}}`. Response `{choices[{finish_reason, message{content, tool_calls}}], usage{input_tokens, output_tokens, total_tokens}}`.
- **Text only** ("Only text input/output is currently supported"). Content parts are `TextPart` only. OCR must happen in the browser.
- Models ACTIVE: `claude-haiku-4-5-20251001`, `claude-haiku-5-5`, `claude-sonnet-4-6`, `claude-sonnet-5`, `claude-sonnet-5-5`, `claude-opus-4-6`, `claude-opus-4-7`, `claude-opus-4-8`, `claude-opus-5`, `claude-opus-5-5`; DEPRECATED `claude-sonnet-4-5-20250929`. Newer models reject `temperature`/`top_p`; never send both.
- Limits per installation: 100 requests/min, 500K tokens/min per model, inference up to **5 min only inside an async consumer with timeoutSeconds >= 300**; context Haiku 200K/64K, Sonnet and Opus 1M/128K.
- Pricing: **no free allowance**, billed to the developer. Input $0.10/credit, output $0.50/credit. Per 1M tokens: Haiku 5.5 $0.50/$2.50, Sonnet 5.5 $2/$10, Sonnet 4.6 $3/$15, Opus 5.5 $4/$20, Opus 4.6-5 $5/$25.
- Data: same moderation as Atlassian first-party AI; high-risk messages blocked. Admins are told at install that the app uses Forge LLMs.

## 9. Rovo

Docs: M/rovo-agent/ (2 Oct 2026), M/rovo-action/ (3 Aug 2026), M/rovo-skill/ (24 Nov 2026), M/rovo-mcp/ (24 Nov 2026)

| Module key | Status | Required | Limits / gotchas |
|---|---|---|---|
| `rovo:agent` | no label (GA) | `key`, `name` (<= 30 chars), `prompt` (string or `resource:<key>;path`) | optional `description`, `icon`, `conversationStarters`, `actions`, `skills`, `followUpPrompt`. Sees only the product it is installed in. Interaction: bridge `rovo` API, Chat panel, `/ai`, Automation. |
| `action` (no `rovo:` prefix) | no label | `key`, `name`, `function` or `endpoint`, `actionVerb` (GET/CREATE/UPDATE/DELETE/TRIGGER), `description`, `inputs` | inputs `{title, type: string|integer|number|boolean, required, description}`; 5 MB data. **Automation-triggered agents never run CREATE/UPDATE/DELETE/TRIGGER actions.** Read `accountId` from `context`, never from inputs. Payload `context.jira.{issueKey, issueId, projectKey, ...}`. |
| `rovo:skill` | **Preview** | `key`, `source.dir`; optional `dependencies.tools[]` (action keys, same app) | dir with `SKILL.md` frontmatter `name` (1-55, lowercase-hyphen, = dir name), `description` (1-1,024), optional `allowed-tools` (space separated, must include every dependency). Body <= 500 lines (warning). 100 MB/dir. No scripts, no skill->skill, no invocation by name. No extra scopes. Needs `app.rovo` from 5 Jan 2027. |
| `rovo:mcp` | **Preview** (external clients Preview too) | `key`, `name` (<= 30), `tools[]` (action keys < 64 chars, max 50) | **One per app.** Endpoint `https://mcp.atlassian.com/forge/<appId uuid>`; OAuth 2.1 consent; user's own permissions. **External exposure off by default: site/org admin turns on tools at Atlassian Administration > Apps > Sites > site > Connected apps > app > tools, per site.** Needs `app.rovo` from 5 Jan 2027. Discovery tool may be generated as `discover_<tag>_<keywords>`. |

```yaml
modules:
  rovo:agent:
    - key: mc-agent
      name: May Contain               # <= 30
      description: Explains why a label is on hold and who must answer.
      prompt: resource:agent-res;prompts/agent.txt
      conversationStarters:
        - Which labels are on hold and why?
      actions:
        - mc-get-holds
        - mc-answer-question
      skills:
        - mc-supplier-change
  action:
    - key: mc-get-holds
      name: Get labels on hold
      function: getHolds
      actionVerb: GET
      description: List print jobs held by an open supplier-change question.
      inputs:
        productKey:
          title: Product key
          type: string
          required: false
          description: Optional product to filter by
  rovo:skill:
    - key: mc-supplier-change
      source:
        dir: skills/mc-supplier-change
      dependencies:
        tools:
          - mc-get-holds
  rovo:mcp:
    - key: mc-mcp
      name: May Contain MCP
      tools:
        - mc-get-holds
resources:
  - key: agent-res
    path: resource/agent
```
- Assignment to work items: `rovo:agentConnector` (Jira only, A2A, remote endpoint) [r5]. Not on the `rovo:agent` page.

## 10. Teamwork Graph

Docs: DAC/platform/teamwork-graph/curated-queries/ (25 Sep 2026), DAC/platform/teamwork-graph/scopes/ (15 Sep 2026); call page, persisted Cypher, connector [r5]

- Status: **Preview**. Raw `cypherQuery` closed to new apps. Use curated queries or persisted Cypher (register per app ID, ~1 min to go live) [r5].
- Endpoint `POST https://<site>.atlassian.net/gateway/api/graphql/twg`; in Forge `api.asUser().requestTeamworkGraph(...)` (`@forge/api`) or `requestTeamworkGraph` (`@forge/bridge`) [r5]. Schema SDL: `GET .../gateway/api/graphql/twg/schema`.
- Curated queries relevant here: `confluencePageContributors(id)`, `confluencePageCreator`, `confluencePageOwners`, `atlassianUserInTeams(userId)`, `atlassianTeamMembers(teamAri)`, `atlassianTeamsBySpace(spaceAri)`, `spacesByAtlassianTeam`, `atlassianUserWorkItems(userId, roles:[ASSIGNED|CREATED|REPORTED|UPDATED|VIEWED], since="P90D")`, `jiraSpaceWorkItems(spaceAri)`, `jiraWorkItemComments(id, since="P30D")`, `jiraWorkItemHierarchy`. **None returns the users of a Jira work item or project.** Use a persisted Cypher query for "recent contributors to these work items", or call `jiraWorkItemComments` and read authors [INFER: comment node fields not checked].
- Args are ARIs (user `ari:cloud:identity::user/<accountId>`), durations ISO-8601. Relay `edges/node/pageInfo`; **`first` max 25** (more = error).
- Scopes: `read:graph:<object>:<product>`, e.g. `read:graph:issue:jira`, `read:graph:project:jira`, `read:graph:user:atlassian`, `read:graph:page:confluence`. Declare every type you traverse through. EAP scopes `read:graph:jira` / `read:graph:confluence` are retired. 50-scope cap per app. **Missing scope => empty success, no error.** Admin can toggle each scope off in Connected apps > app > Permissions (page says "site administrators"; r5 recorded org admin needed at install - treat as org admin to be safe).
- Results are permission-filtered for the calling user (asUser).
- `graph:connector` [r5, not re-opened]: Jira install only; scopes `write:object:jira`, `read:object:jira`, `delete:object:jira`; SDK `@forge/teamwork-graph`; fixed object types (document, work item, project, test..., no custom "Product"/"Label" type); banned: emails, calendar, recordings, HR, regulated financial/health, GDPR special categories; org admin must press Connect. Rate limits 100 objects/request, 1,500/min.

## 11. Custom UI on a phone

Docs: F/custom-ui/iframe/ (11 Nov 2024), DAC/cloud/jira/platform/developing-apps-for-jira-cloud-mobile/ (13 Dec 2026)

- Iframe feature policy (fixed, cannot be changed): **`camera`, `microphone`, `display-capture`, `clipboard-write`, `fullscreen`**. Sandbox: `allow-downloads`, `allow-forms`, `allow-modals`, `allow-pointer-lock`, `allow-same-origin`, `allow-scripts`. Geolocation not listed.
- No changelog entry for camera/mic was found: the current Forge changelog page only serves recent entries, and a search returned only the iframe page and a 2021 forum thread "Use mediaDevices API in Jira forge app not allowed" (https://community.developer.atlassian.com/t/use-mediadevices-api-in-jira-forge-app-not-allowed/52699, title only), which predates the policy. The iframe page (Nov 2024) is the only documented source. [UNVERIFIED changelog entry]
- Jira mobile apps (iOS 165+, Android 103+): only **issue glance, issue context, right context web panel**. Issue context shows by default; hide with `jiraNativeAppsEnabled: false`. Page uses Connect terms. **Global pages are not rendered in the mobile apps.** Whether camera works inside the mobile app webview: [UNVERIFIED].
- So the QR code should open the site URL in the phone browser: `https://<site>/jira/apps/{appId}/{envId}/scan` (global page subpage) or the `global:fullPage` route. Login required unless `unlicensedAccess: [anonymous]` on `jira:globalPage` (then only `asApp`, shared `unidentified` accountId; put a signed token in the QR) [INFER].
- `getUserMedia` needs HTTPS (site is HTTPS) and a user gesture on iOS [INFER].
- `BarcodeDetector`: not a DAC topic. Chromium-based Android browsers support it; Safari/iOS and Firefox do not by default [UNVERIFIED, from general knowledge]. Ship zxing-wasm as the fallback, which needs `unsafe-eval`.

## 12. Distribution and Runs on Atlassian

Docs: F/distribute-your-apps/ (30 Oct 2026); Runs on Atlassian [r5]

- `forge deploy -e production` then Developer console > Distribution > Edit > **Sharing** (anyone with link) / Sharing within organization / Not sharing (contributors only, CLI only).
- **Apps with `licensing` in the manifest or submitted to Marketplace cannot be shared by installation link**: copy the code, new unlicensed app ID, share that.
- "Generate new link" disables the old link permanently.
- Installing user must be a site admin. You choose the Atlassian apps (Jira only is safest).
- Updates with new scopes: admins must approve; until then the app runs with the old permissions (rolling releases ship code-only parts). Adding `llm`, `sql`, `objectStore` = major version. **Freeze the manifest before submission.**
- Egress: anything in `permissions.external` (non-analytics) or `remotes` breaks Runs on Atlassian; LLMs, SQL, KVS, Object Store keep it. `forge eligibility` tool exists [r5; command name UNVERIFIED].

## 13. Forge CLI

Docs: F/cli-reference/ (20 Nov 2026), F/cli-reference/create/ (7 Dec 2026)

- Install `npm i -g @forge/cli@latest`; `forge login`.
- `forge create [options] [app-name]`: `-t/--template <name>`, **`--preset <id>` one of `jira-global-page-issue-panel`, `jira-admin-page-issue-panel`, `confluence-macro-global-settings`, `rovo-agent-skill`, `global-ui-jira-issue-panel`**, `-d`, `--personal`, `--skip-dependencies`, `-s/--developer-space-id`, `-y/--accept-terms`, `--non-interactive`.
- **Non-interactive mode `auto` (default) turns ON when Claude Code / Rovo Dev / Windsurf runs the CLI.** Missing values fail with `MISSING_INPUT` and a "Next:" command. `forge settings set non-interactive off` or `FORGE_NON_INTERACTIVE` to change.
- `forge developer-spaces create` (CLI 16.1.0) for scripted create.
- Add `.forge/` to `.gitignore` (holds tunnel files and tokens).
- `forge tunnel`, `forge lint [--fix]`, `forge deploy -e <env>`, `forge install --site <site> --product jira`, `forge variables set [--encrypt] KEY value`, environments `development|staging|production`: standard commands, pages not opened this round [UNVERIFIED syntax]. Tunnel works for customer and anonymous invocations (unlicensed-access page).

## Sample apps closest to May Contain

1. Rovo agent + skill + action: https://bitbucket.org/atlassian/forge-rovo-skills/ (linked from rovo:skill page); or `forge create --preset rovo-agent-skill`.
2. Issue panel + global page starter: `forge create --preset jira-global-page-issue-panel` (CLI preset); Custom UI issue panel with resolvers: https://bitbucket.org/atlassian/todo-app-custom-ui/
3. Forge LLM examples (incl. agentic tools; long-running LLM + Realtime tutorial at F/llm-long-running-process-with-forge-realtime/): https://bitbucket.org/atlassian/forge-llm-examples/src/main/
4. Forge SQL with migrations: https://bitbucket.org/atlassian/forge-sql-examples/src/main/book-management-typescript/
5. Object Store frontend upload: https://bitbucket.org/atlassian/forge-ui-object-store-example-app/src/main/
6. Global UI with Frame (Custom UI inside global:ui): https://bitbucket.org/atlassian/global-and-full-page-apps/src/main/Global-UI-Frame-Routing-Example/
7. Agent assignment (agentConnector): https://github.com/ibuchanan/explore-jira-agent-assignment [r5, not opened]
No official sample combining a trigger + workflow validator was found.

## Spikes, in order
1. Expression validator reading `issue.properties[...]` on a team-managed AND company-managed project, attached via `workflows/update` from the app.
2. Assets `POST /object/aql` via `asApp()` before and after adding the app to the schema Users role; and via offline `asUser(accountId)`.
3. `publishGlobal` from a consumer to a `jira:globalPage` `subscribeGlobal`.
4. Camera + zxing-wasm + Tesseract (bundled assets, `unsafe-eval`, `blob:`) in a phone browser on `/jira/apps/...` and on `global:fullPage`.
5. Object Store bridge `upload` with SHA-256 checksum from that phone page.
6. Persisted Cypher for "users who updated/commented on these work items in P30D".
