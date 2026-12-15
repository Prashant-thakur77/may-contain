# Contributing

May Contain decides when a food label is held, so changes are judged by one question: does this
make a wrong decision more or less likely? This file says how to set up, what a change must include, and the rules
the project does not bend.

## Set up

Requires Node 24, npm, and the Forge CLI through `npx forge`. Python 3 is needed only for the evaluation scripts.

```sh
git clone https://github.com/Prashant-thakur77/may-contain.git
cd may-contain
npm install
npm test                                  # backend, rules and UI unit tests
npm run test:e2e -w @may-contain/ui       # Playwright with axe, light and dark
npm run golden -w @may-contain/rules      # TypeScript port of the frozen rules vs the Python rules
npm run eval:v2 -w @may-contain/rules     # the app's rule tables on the development half of the labels
```

To run the app on your own Jira site: `npx forge login`, `npx forge register`, `npm run build:ui`,
`npx forge deploy`, then `npx forge install` on a development site with Jira Service Management. The full manual
test is in [docs/testing.md](docs/testing.md).

## The rules that do not bend

- **Allergen decisions come only from `packages/rules`.** The model copies quoted fields out of a supplier's note
  and nothing else. A change that lets a model decide, rank or "confirm" an allergen will not be merged.
- **Every rule row has a source.** A row can name its own source with `cite`, a key that must exist in
  `packages/rules/data/_sources.yaml`. A row without `cite` falls back to the law citation of each market it
  applies to (from `_markets.yaml`). The generator fails on a citation key that is not in `_sources.yaml`, and on a
  row that would have no citation in one of its markets; rows in `_unknowns.yaml` always need their own `cite`. If
  the market's law is not the real source for a hidden name, give the row its own `cite`. See
  [docs/rules-format.md](docs/rules-format.md).
- **Every number shown comes from a script.** Numbers in the README, the submission text, the website and the
  Results page come from the committed results files in `eval/` (`scripts/numbers.mjs`,
  `scripts/readme-numbers.mjs`, `scripts/collect-results.mjs`). Never type one by hand; CI checks the README.
- **The app makes no outside calls.** The manifest has no external permissions. A feature that needs an outside call has to
  ship its data with the release instead (see `scripts/recall-snapshot.mjs`).
- **Insert-only history.** Answers, change events and the audit record are never updated or deleted; a test enforces
  this.
- **Unknown is not a pass.** If the app cannot tell, it holds the job and asks the owner. Do not turn an unknown (a
  hold whose question is to get a breakdown from the supplier) into a pass to reduce noise.

## What a pull request needs

1. One change per pull request, described in plain words: what changes for the user, and why.
2. Tests: a unit test for new logic; for rules, a test in `packages/rules/test` with the label text that motivated
   it, and a passing golden test. If the golden test changes, say why the frozen rules should move.
3. For a rules change, the effect on the evaluation: run `npm run eval:v2 -w @may-contain/rules` before and after,
   and paste the recall and extra-flag lines. It scores the YAML rule tables the app runs on the development half of
   the labels. `eval/score.py` and `eval/swap.py` measure the frozen Python rules (`eval/rules.py`) behind the
   published held-out numbers; they do not read the YAML tables, so a rules change does not move them. A change
   that raises recall but adds many extra flags needs a reason.
4. For a screen change, a light and dark screenshot and a passing `npm run test:e2e -w @may-contain/ui` (axe runs in
   it).
5. `npx forge lint` with no issues.

Commit messages are one short plain line saying what changed.

## Good first contributions

- Real packet photos for the packet check evaluation (your own photos of packets you own; tell us the licence).
- Hidden names or exceptions we miss, with a source, especially for the EU, UK, Canada and Australia/New Zealand.
- Testing by people who manage food labels: what confused you, what you expected to happen.
- Translations of the packet check's reading for labels in other languages.

## Reporting a bug

Open an issue with the template. For a wrong allergen decision, include the ingredient text, the market, what the
app said and what the label should declare. For a security problem, follow [SECURITY.md](SECURITY.md) instead.
