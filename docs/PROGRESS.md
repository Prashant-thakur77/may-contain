# Progress

Dev site: one-atlas-twja (Jira, JSM, Assets). Environment: development.

| Step | State | Checked on the dev site |
| --- | --- | --- |
| P1 Rules package | Done. 1,137 tests; golden parity with the frozen Python rules on all 2,645 labels | n/a |
| P2 Forge skeleton, SQL, KVS | Done. 14 migrations | Migrations run on install and on demand |
| P3 Spikes | S1, S2, S7, S8, S9 answered; S3, S4, S5, S6 partly (docs/spikes.md); S10 needs a second site | Yes |
| P4 Demo factory | Done. Build about 55 s with Assets objects; Remove leaves nothing behind | Yes |
| P5 Change pipeline | Done. Peanut note holds LP-1 and LP-2 within about 30 s; harmless note passes with a reason | Yes |
| P6 Panels, hold page, owner | Done. Answers, refusal of "may contain", label update, reopen, escalation job | Yes (flow through resolvers) |
| P7 Packet check | Done. Barcode, OCR, overlay, upload, paste, photo save | Headless Chromium only |
| P8 Rovo, skill, MCP | Agent, 4 GET actions, skill and MCP module in the manifest; docs/skill.md to write | Deployed |
| P9 Evals | Evals 1 and 2 frozen and reproduced; Evals 3 to 6 and the soak in progress | |
| P10 Polish and docs | Not started | |

## Tests

- `npm test` runs the backend (24), rules (1,137) and UI unit (56) suites.
- `npm run test:e2e -w @may-contain/ui` runs 43 Playwright tests with axe in light and dark mode; `npm run test:scan -w @may-contain/ui` runs the 4 packet-check tests with a fake camera.

## Manual steps that need a person

- Add the "Supplier change" request type to a portal group (Project settings, Request types) so suppliers see it on the portal.
- Turn on the MCP tools for Rovo in the site's admin settings if outside agents should use them.
