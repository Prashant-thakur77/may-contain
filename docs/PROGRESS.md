# Progress

Dev site: one-atlas-twja (Jira, JSM, Assets). Environment: development.

| Step | State | Checked on the dev site |
| --- | --- | --- |
| P1 Rules package | Done. 1,137 tests; golden parity with the frozen Python rules on all 2,645 labels | n/a |
| P2 Forge skeleton, SQL, KVS | Done. 14 migrations | Migrations run on install and on demand |
| P3 Spikes | S1, S2, S7, S8, S9 answered; S3, S4, S5, S6 partly, with fallbacks (docs/spikes.md); S10 run as an uninstall and reinstall on the same site (one developer site per account): judge's path 8 of 8 | Yes |
| P4 Demo factory | Done. Build about 55 s with Assets objects; Remove leaves nothing behind. Film data (40 products, nine dated holds) from Settings | Yes |
| P5 Change pipeline | Done. Peanut note holds LP-1 and LP-2 within about 30 s; harmless note passes with a reason | Yes |
| P6 Panels, hold page, owner | Done. Answers, refusal of "may contain", label update, reopen, escalation job | Yes (flow through resolvers) |
| P7 Packet check | Done. Barcode, OCR, overlay, upload, paste, photo save | Headless Chromium only |
| P8 Rovo, skill, MCP | Agent, 4 GET actions with the caller's Jira permissions, skill and MCP module; docs/skill.md for outside agents | Actions checked through the dev trigger |
| P9 Evals | Evals 1 and 2 frozen and reproduced. Eval 3 (model alone), Eval 4 (reading notes, 120 labelled notes), Eval 5 (recall replay), Eval 6 (packet check, synthetic renders) and the soak are scripted; their numbers feed the README and the Results page | Recorded against the development deployment |
| P10 Polish and docs | README with generated numbers, architecture, data handling, testing, accessibility, packet check, skill guide; CI workflow; release deploy without the development trigger (staging is eligible for Runs on Atlassian) | |

## Tests

- `npm test` runs the backend (45), rules (1,137) and UI unit (56) suites.
- `python3 eval/judge_path.py --build` runs the judge's path on the development site: 8 of 8 after a fresh install.
- `python3 eval/soak.py --n 500` on a freshly built demo: 525 notes, 0 wrong outcomes, 0 errors, 0 lost, 0 duplicate holds (numbers in `eval/results/soak.json`).
- `npm run test:e2e -w @may-contain/ui` runs 43 Playwright tests with axe in light and dark mode; `npm run test:scan -w @may-contain/ui` runs the 4 packet-check tests with a fake camera.

## Manual steps that need a person

- Add the "Supplier change" request type to a portal group (Project settings, Request types) so suppliers see it on the portal.
- Turn on the MCP tools for Rovo in the site's admin settings if outside agents should use them.
