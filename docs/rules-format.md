# Rule tables: format and process

This is the specification of the allergen rule tables in `packages/rules/data/`, of the generator that
turns them into code, and of the steps and tests for changing them. How the engine uses the tables at run
time is in [how-it-decides.md](how-it-decides.md#how-the-rules-find-allergens).

Counts in this file were computed on 15 December 2026 by loading every YAML file with the `yaml` package
and counting the `rules:` and `exceptions:` lists, and the `rows:` list of `_unknowns.yaml`.

## Contents

- [File layout](#file-layout)
- [Allergen files](#allergen-files)
- [Rule rows](#rule-rows)
- [Exception rows](#exception-rows)
- [Terms and patterns](#terms-and-patterns)
- [Citations and `_sources.yaml`](#citations-and-_sourcesyaml)
- [Markets and `_markets.yaml`](#markets-and-_marketsyaml)
- [Unknowns: `_unknowns.yaml`](#unknowns-_unknownsyaml)
- [Refined oils: `_refined_oils.yaml`](#refined-oils-_refined_oilsyaml)
- [What the generator checks](#what-the-generator-checks)
- [How to add a hidden name](#how-to-add-a-hidden-name)
- [How to add or limit a rule for one market](#how-to-add-or-limit-a-rule-for-one-market)
- [How to add an exception](#how-to-add-an-exception)
- [Tests that must pass](#tests-that-must-pass)
- [Two rule sets: the YAML tables and the frozen evaluation rules](#two-rule-sets-the-yaml-tables-and-the-frozen-evaluation-rules)

## File layout

```
packages/rules/
├── data/
│   ├── _sources.yaml        citation keys: label and https URL
│   ├── _markets.yaml        the five markets: law, declaration form, precautionary source
│   ├── _unknowns.yaml       vague names that hold for a breakdown
│   ├── _refined_oils.yaml   refined soy and peanut oil policy per market
│   └── <allergen>.yaml      one file per allergen, named by its id
├── scripts/
│   ├── gen-table.mjs        YAML -> src/generated/table.ts, with validation
│   ├── golden.mjs           frozen evaluation metrics, recomputed in TypeScript
│   ├── golden-parity.mjs    per-label parity with eval/rules.py
│   └── eval-v2.mjs          the YAML tables scored on the development half
├── src/generated/table.ts   generated; committed; never edit by hand
└── test/                    vitest suites
```

Files starting with `_` are shared tables. Every other `.yaml` file is one allergen. The 15 allergen ids
are fixed in `scripts/gen-table.mjs` and `src/types.ts`: `milk`, `egg`, `fish`, `crustacean`, `mollusc`,
`tree_nut`, `peanut`, `wheat`, `gluten`, `soy`, `sesame`, `celery`, `mustard`, `lupin`, `sulphite`. Each
must have exactly one file, `<id>.yaml`.

Rows per file:

| File | Rule rows | Exception rows | Markets (from `names`) |
| --- | --- | --- | --- |
| `celery.yaml` | 2 | 0 | EU, UK |
| `crustacean.yaml` | 11 | 1 | US, EU, UK, CA, ANZ |
| `egg.yaml` | 12 | 1 | US, EU, UK, CA, ANZ |
| `fish.yaml` | 31 | 0 | US, EU, UK, CA, ANZ |
| `gluten.yaml` | 8 | 2 | EU, UK, CA, ANZ (includes every wheat row) |
| `lupin.yaml` | 2 | 0 | EU, UK, ANZ |
| `milk.yaml` | 54 | 13 | US, EU, UK, CA, ANZ |
| `mollusc.yaml` | 12 | 3 | EU, UK, CA, ANZ (`not_in: US`) |
| `mustard.yaml` | 3 | 0 | EU, UK, CA |
| `peanut.yaml` | 9 | 0 | US, EU, UK, CA, ANZ |
| `sesame.yaml` | 11 | 0 | US, EU, UK, CA, ANZ |
| `soy.yaml` | 12 | 1 | US, EU, UK, CA, ANZ |
| `sulphite.yaml` | 4 | 0 | EU, UK, CA, ANZ |
| `tree_nut.yaml` | 20 | 4 | US, EU, UK, CA, ANZ |
| `wheat.yaml` | 24 | 4 | US, CA, ANZ |
| **Total** | **215** | **29** | |

`_unknowns.yaml` has 10 rows and `_sources.yaml` has 18 citation keys. A row can hold many terms; the
term count is larger.

## Allergen files

Top-level keys of `<allergen>.yaml`:

| Key | Required | Type | Meaning |
| --- | --- | --- | --- |
| `id` | yes | allergen id | Must equal the file name without `.yaml` |
| `icon` | yes | one of `milk egg wheat fish shrimp shell nut peanut soy sesame celery mustard lupin sulphite grain` | Icon in the UI |
| `names` | yes | map market → display name | **Decides the markets.** The allergen exists in a market only if it has a name there. At least one market |
| `sources` | no | list of citation keys | Shown in the UI as the allergen's sources. Each must exist in `_sources.yaml` |
| `includes` | no | list of allergen ids | Every rule row and exception of the listed allergens also counts for this one. Used once: `gluten` includes `wheat` |
| `reason` | no | map market → text | Added to every hit's `reason` in that market. Used for the sulphite thresholds ("Declare when above 10 mg/kg ...") |
| `not_in` | no | map market → `{cite, why}` | A market where the allergen is deliberately not one, with the reason. Used once: molluscs in the US (FDA Q&A B.9) |
| `rules` | yes | list of rule rows | Names and hidden names |
| `exceptions` | yes (may be `[]`) | list of exception rows | Look-alikes that are not this allergen |

The allergen's law in each market is not written in its file: it is the `law` key of that market in
`_markets.yaml`, and it is the citation of any row that has no `cite`.

Example, `peanut.yaml` (abridged):

```yaml
id: peanut
icon: peanut
names: {US: Peanut, EU: Peanuts, UK: Peanuts, CA: Peanut, ANZ: Peanut}
sources: [fda_allergies, eu_annex2, uk_annex2, cfia, fsanz, fare_label]
rules:
  - {id: peanut, kind: name, terms: [peanut(s)]}
  - {id: groundnut, terms: [groundnut(s), ground nut(s)], cite: fare_label}
  - {id: satay, terms: [satay], compound: true}
exceptions: []
```

## Rule rows

| Key | Required | Type | Meaning |
| --- | --- | --- | --- |
| `id` | yes | string | Unique within the file. The generated `rule_id` is `<allergen>.<kind>.<id>`, for example `milk.derived.whey`. Rule ids appear in the panel, the audit CSV and the tests, so do not rename a row casually |
| `kind` | no | `name` or `derived` | `name` for the allergen's own name, `derived` (the default) for a hidden name |
| `terms` | one of `terms` or `patterns` | list of strings | Literal words, see [terms and patterns](#terms-and-patterns) |
| `patterns` | one of `terms` or `patterns` | list of regular expressions | For codes and numbers that a literal cannot express |
| `markets` | no | list of markets | Limits the row to these markets. Every market listed must also be in the allergen's `names`. Absent means every market of the allergen |
| `cite` | no | citation key | The row's own source. Absent means the market's law |
| `compound` | no | boolean | The term names a made-up food (praline, custard, Worcestershire, pasta). It counts only when the ingredient has no bracketed breakdown; with a breakdown, the breakdown decides |
| `node_only` | no | boolean | The match must be the whole sub-ingredient, and its parent ingredient must match `parent`. Used for bare additive numbers: "PRESERVATIVE (223)" |
| `parent` | with `node_only` | regular expression | What the parent ingredient's own text must contain, for example `preservatives?\|antioxidants?\|improvers?` |
| `example` | no | string | A note for readers. The generator ignores it |

Example, `sulphite.yaml`:

```yaml
- {id: e_number, patterns: ['e\s?-?22[0-8]', 'ins\s?22[0-8]'], cite: quebec, example: E223}
- {id: code_number, patterns: ['22[0-8]'], node_only: true, parent: 'preservatives?|antioxidants?|improvers?', cite: fsanz, example: "Preservative (223)"}
```

## Exception rows

| Key | Required | Type | Meaning |
| --- | --- | --- | --- |
| `id` | yes | string | Unique among the file's exceptions. `rule_id` is `<allergen>.exception.<id>` |
| `terms` | yes | list of strings | The look-alike words |
| `why` | yes | string | One sentence on why it is not the allergen. The generator refuses an exception without it |
| `markets` | no | list of markets | Limits the exception to these markets, for exclusions that only one law makes |
| `cite` | no | citation key | The source of the exclusion |

How an exception takes effect: for each allergen and market the engine builds one regular expression with
every term and every exception term as separate alternatives, longest first. A longer exception ("cocoa
butter") therefore matches before the shorter name inside it ("butter"), and a match on an exception is
thrown away. An exception only needs to be longer than, or start before, the term it blocks; it does not
need to repeat it.

Exceptions inherited through `includes` are dropped when they contain one of the including allergen's own
terms: wheat's "barley flour" exception does not stop gluten from matching "barley flour".

Example, `gluten.yaml` (an exception for two markets only):

```yaml
- {id: glucose_syrups, terms: [wheat glucose syrup(s), wheat based glucose syrup(s), barley glucose syrup(s),
   barley based glucose syrup(s), wheat dextrose, wheat maltodextrin(s), wheat based maltodextrin(s)],
   markets: [EU, UK], cite: eu_annex2,
   why: "Wheat- and barley-based glucose syrups, dextrose and wheat maltodextrins are excluded (Annex II, item 1(a)-(c))."}
```

In the US the same words still match wheat, because `wheat.yaml` has no such exception.

## Terms and patterns

**Terms** are literal. The generator:

1. trims and lowercases each term;
2. expands every bracketed part as optional, recursively: `natural flavo(u)r(s)` becomes `natural
   flavours`, `natural flavour`, `natural flavors`, `natural flavor`; `wheat flour(s)` becomes `wheat
   flours` and `wheat flour`;
3. turns every run of spaces and hyphens into one space;
4. drops repeats.

After expansion a term may not contain any of `. * + ? ^ $ { } ( ) | [ ] \`; use `patterns` for that.

At match time each space in a term matches one or more spaces or hyphens, matching ignores case, and the
whole term must stand alone: the characters on either side may not be a Unicode letter, digit or
underscore. So `butter` does not match "BUTTERNUT", and `peanut butter` matches "PEANUT-BUTTER". No term
matches across a bracket, because brackets are replaced before matching.

Plurals are not automatic. Write `walnut(s)`, not `walnut`.

**Patterns** are JavaScript regular expressions, matched with the `i` and `u` flags inside the same word
boundaries. They may not contain a capturing group: write `(?:...)`. A pattern sorts ahead of every
literal term.

**One owner per term.** A term (after expansion) may appear only once in a file, across all rules and
exceptions. The same word may appear in two allergen files: "shellfish" is a name row in both
`crustacean.yaml` and `mollusc.yaml`, and "nougat" is a compound row in both `milk.yaml` and
`tree_nut.yaml`.

## Citations and `_sources.yaml`

`_sources.yaml` maps a citation key to `{label, url}`:

```yaml
fare_label:
  label: "FARE: How to Read a Label"
  url: https://www.foodallergy.org/media/1706/download
```

Rules:

- Every key needs a `label` and a `url` starting with `https://`.
- Every `cite`, `sources` entry, `law`, `precautionary`, `not_in` cite, unknown `cite` and refined-oil
  `cite` must be a key in this file.
- Every rule row must resolve to a citation in every market it applies to: its own `cite`, or the
  market's `law`.

The 18 keys are: `fda_allergies`, `fda_qa`, `fda_faq`, `eu_annex2`, `eu_art21`, `uk_annex2`,
`fsa_guidance`, `fsa_ppds`, `fsa_pal`, `cfia`, `hc_sesame`, `fsanz`, `fare_label`, `fare_tips`,
`quebec`, `auk_lupin`, `fda_gluten_free`, `eu_gluten_free`. The reuse terms of each source are listed in
`THIRD_PARTY_LICENSES.md`.

The citation's label and URL travel with every hit (`Hit.citation`), so a new key shows up in the
evidence card without any UI change.

## Markets and `_markets.yaml`

The market ids are fixed: `US`, `EU`, `UK`, `CA`, `ANZ`. `_markets.yaml` gives each one:

| Key | Meaning | Values today |
| --- | --- | --- |
| `label` | Display name | United States, European Union, United Kingdom, Canada, Australia and New Zealand |
| `law` | Citation key of the allergen law; the default citation of every row in that market | `fda_allergies`, `eu_annex2`, `uk_annex2`, `cfia`, `fsanz` |
| `declaration` | How the pack declares allergens: `contains-line`, `emphasis` or `emphasis-and-contains` | US and CA `contains-line`; EU and UK `emphasis`; ANZ `emphasis-and-contains` |
| `precautionary` | Citation key for precautionary ("may contain") labelling | `fda_qa`, `eu_art21`, `fsa_pal`, `cfia`, `fsanz` |

Which allergens a market has comes from the allergen files' `names`, not from this file: 9 in the US, 14
in the EU and the UK, 13 in Canada and 13 in ANZ. `table.test.ts` pins the US nine and the EU fourteen.

The wording of a proposed Contains line per market is code, not data: `formatContainsLine()` in
`src/label.ts`.

## Unknowns: `_unknowns.yaml`

Vague names that can hide an allergen. A match becomes an `unknown` (`rule_id` `unknown.<id>`) and holds
the job until the supplier gives a breakdown.

| Key | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Unique |
| `terms` / `patterns` | at least one | As for rule rows |
| `qualifiers` | no | Terms that name the source. If one appears in the same ingredient, it is not vague: `lecithin` with qualifier `sunflower` |
| `cite` | yes | Citation key |
| `why` | no | Shown with the unknown |

An unknown is also resolved when the ingredient has a bracketed breakdown. The top-level `reason:` key in
the file is for readers; the engine always reports `needs sub-ingredients`.

## Refined oils: `_refined_oils.yaml`

| Key | Meaning |
| --- | --- |
| `exempt` | Per market: `allergens` (which allergens are exempt in a refined oil), `cite`, `why`. Today: US soy and peanut; EU and UK soy. CA and ANZ have no entry, so refined oils are hits there |
| `never_exempt` | `terms` that make an oil keep its protein (cold pressed, expeller pressed, extruded, unrefined, virgin, crude, gourmet), with `cite` and `why` |
| `oil_words` | Words that end an oil phrase: `oil`, `oils` |
| `vocabulary` | Words that may sit inside an oil phrase ("partially hydrogenated soybean and/or canola oil") |

Only soy and peanut matches are tested against this policy (`engine.ts`, inside `analyze()`). An exempt
oil becomes a `note`, not a hit, unless the site turns on **Declare refined oils**.

## What the generator checks

`npm run gen -w @may-contain/rules` runs `scripts/gen-table.mjs`. It collects every problem and, if
there are any, prints them all and exits 1 without writing the table. It checks:

| Check | Message |
| --- | --- |
| Every source has a label and an https URL | `_sources.yaml: <key> needs label and https url` |
| Every citation key exists | `<where>: unknown citation key <key>` |
| `_markets.yaml` has all five markets | `_markets.yaml: missing <market>` |
| The allergen id is known and matches the file name | `unknown allergen id`, `file name must be <id>.yaml` |
| The icon is known | `unknown icon <icon>` |
| `names` uses known markets and has at least one | `unknown market <m>`, `no markets` |
| Row and exception ids are present and unique | `missing or duplicate id` |
| `kind` is `name` or `derived` | `kind must be name or derived` |
| Terms are non-empty strings without regex characters | `empty or non-string term`, `term "<t>" has regex characters; use patterns instead` |
| A term is used once per file | `term "<t>" already used by <row>` |
| A row has terms or patterns | `needs terms or patterns` |
| Patterns compile and have no capturing group | `bad pattern`, `has a capturing group; use (?:...)` |
| Row markets are known and belong to the allergen | `unknown market`, `market <m> not in the allergen's markets` |
| Every exception has a `why` | `needs a why` |
| `includes` names a known allergen | `includes unknown allergen <id>` |
| Every rule row has a citation in every market it applies to | `<allergen>.<row>: no citation for <market>` |
| All 15 allergen files exist | `missing data/<id>.yaml` |
| Unknown rows have an id, terms or patterns, and a `cite` | `needs cite` |
| Refined-oil markets and allergens are known | `unknown market`, `unknown allergen` |

On success it writes `src/generated/table.ts` with the whole table as JSON and
`RULES_VERSION`, the first 8 hex characters of the SHA-1 of that JSON, and prints a line such as
`gen-table: 15 allergens, 244 rows, 10 unknown rows, version 428e90cc`. The version is shown on the
Results page next to the frozen evaluation hash, so a screenshot says which table produced it. Any change
to the YAML changes the version.

## How to add a hidden name

Example: a label says "QUARK" and you want it found as milk (it already is; the steps are the same for
any new name).

1. Find the source that says the name is the allergen. If its citation key is not in `_sources.yaml`,
   add it with a `label` and an `https://` URL, and add its reuse terms to `THIRD_PARTY_LICENSES.md`.
2. Add a row to the allergen file, in the `rules:` list:

   ```yaml
   - {id: quark, terms: [quark], cite: fare_label}
   ```

   Give plural and spelling variants with brackets (`yog(h)urt(s)`). Add `compound: true` if the name is
   a made-up food whose breakdown, when printed, should decide. Leave `cite` out only if the market's law
   itself is the source.
3. Check the term does not already appear in another row or exception of the same file. Check it does not
   sit inside a longer word or phrase that is not the allergen; if it does, add that phrase as an
   exception in the same change (see below).
4. Run `npm run gen -w @may-contain/rules`. Fix every message it prints.
5. Add a test in `packages/rules/test/engine.test.ts` with the real label text that motivated the row,
   asserting the allergen, the `rule_id` and the matched text. `table.test.ts` already checks every term
   of every row on its own, in the first market of the row.
6. Run `npm test -w @may-contain/rules` and then `npm test` at the root (the backend tests run the demo
   notes through the rules, and `test/film.test.ts` checks every film label still declares what the
   rules find).
7. See what the change does to real labels: `npm run eval:v2 -w @may-contain/rules` rewrites
   `eval/results_v2_dev.json` (the YAML tables on the development half; `-- --show` would list each miss
   and extra flag). Report the before and after recall and extra flags in the pull request. Do not score
   the test half.
8. Commit the YAML, the regenerated `src/generated/table.ts`, the test, and `eval/results_v2_dev.json`.

## How to add or limit a rule for one market

- **A name that counts only in some markets.** Add `markets:` to the row. Every listed market must have a
  name in the allergen's `names`. Example from `tree_nut.yaml`:

  ```yaml
  - {id: pine_nut, kind: name, terms: [pine nut(s), pinenut(s), pignoli, ...], markets: [US, CA, ANZ]}
  ```

  Pine nuts are tree nuts in the US, Canada and ANZ, and not in the EU or UK list. Traced: "PINE NUTS" is
  nothing in the EU and a tree nut in Canada.
- **An exclusion that only one law makes.** Add `markets:` and `cite:` to the exception, as
  `glucose_syrups` and `lactitol` do.
- **An allergen in a new market.** Add the market's display name to `names`. Every row without `markets`
  then applies there, cited to that market's `law`. Check each row still makes sense there, and add
  `markets:` to the ones that do not.
- **A market where an allergen deliberately is not one.** Leave the market out of `names` and add a
  `not_in` entry with `cite` and `why`, so the UI can say why.
- **A threshold or condition that text cannot measure.** Put it in the allergen's `reason` for that
  market. It is attached to every hit.
- **A new market.** This is a code change, not a data change: the market id must be added to `MARKETS` in
  `scripts/gen-table.mjs`, `MARKET_IDS` in `src/types.ts`, `formatContainsLine()` and `PAL_CITATION` in
  `src/label.ts`, the market list in `src/settings.ts`, and `_markets.yaml`.

After any of these, run steps 4 to 8 of [How to add a hidden name](#how-to-add-a-hidden-name), with a test
for each market the change touches.

## How to add an exception

1. Write the look-alike as the whole phrase that contains the allergen term ("cocoa butter" for
   "butter"). The engine tries longer alternatives first at each position, so the whole phrase wins over
   the term inside it. A phrase that does not contain the term, or starts after it, blocks nothing.
2. Add it to the allergen's `exceptions:` with an `id`, `terms` and a one-sentence `why`. Add `markets`
   and `cite` if a law makes the exclusion.
3. If the same phrase also contains a second allergen, it stays that allergen: "PEANUT BUTTER" is in
   `milk.exception.nut_seed_butters` and is still found as peanut.
4. Run the generator and the tests as above. `table.test.ts` checks that every exception term finds no
   hit for its allergen, in the first market where the exception applies.

## Tests that must pass

| Command | What it checks for the tables |
| --- | --- |
| `npm run gen -w @may-contain/rules` | Every check in [What the generator checks](#what-the-generator-checks) |
| `npm test -w @may-contain/rules` | Regenerates the table, then: `table.test.ts` (every term hits its row with an https citation; every exception term finds nothing for its allergen; in the EU every wheat term is gluten and not wheat; rule ids unique; every row has a citation in every market; 14 EU allergens, the US nine), `engine.test.ts` (named exceptions, refined oils, market maps, spans, the tree, unknowns, custom synonyms, diff), `property.test.ts` (fast-check: the parser and `analyze()` never throw, spans slice to their text, hits only report allergens the market has, declaring refined oils never removes an allergen, a diff of a text with itself is empty), `label.test.ts`, `claims.test.ts`, `score.test.ts` and `golden.test.ts` |
| `npm test` (root) | The above plus the backend suite (the demo notes, film labels, registers) and the UI suite |
| `npm run golden -w @may-contain/rules` | Builds the package, then `scripts/golden.mjs` (recomputes the frozen metrics) and `scripts/golden-parity.mjs` (per-label parity). CI runs this step |

The golden test (`test/golden.test.ts`) does not read the YAML. It checks the frozen evaluation rules
(next section): the TypeScript port must reproduce `eval/results_test.json` and `eval/results_dev.json`
metric for metric, give the same keyword sets and derived evidence as `eval/rules.py` on all 2,645
labels in `eval/labels.json` (compared with `eval/preds_py.json`), and pin `LEGACY_RULES_SHA1` to
`2dd05ac3`. A YAML change therefore cannot break it, and a failing golden test means `src/legacy.ts`,
`src/score.ts`, `src/pyround.ts` or the eval files changed.

## Two rule sets: the YAML tables and the frozen evaluation rules

There are two rule sets in the repository, on purpose.

| | YAML tables (`packages/rules/data`) | Frozen evaluation rules (`eval/rules.py`) |
| --- | --- | --- |
| Used by | The app, the UI, the packet check, Rovo | Evals 1 and 2, the ablation, the published real-label numbers |
| Markets | US, EU, UK, CA, ANZ | US only, 9 allergens (shellfish as one group) |
| Version | `RULES_VERSION` (SHA-1 prefix of the generated JSON) | SHA-1 of `eval/rules.py`, stored in `eval/rules.frozen.sha1` |
| TypeScript | `src/engine.ts` with `src/generated/table.ts` | `src/legacy.ts`, an exact port |
| Scored on | The development half while tuning (`npm run eval:v2`), then the test half once (`eval/results_v2_test.json`) | The test half, once, after it was frozen |
| May change | Yes, with the steps above | No |

**The frozen-rules SHA-1 process.**

1. `eval/rules.py` was tuned on the development half only, then frozen. `eval/rules.frozen.sha1` holds
   `sha1sum eval/rules.py`: `2dd05ac3284d7395ac861f1d547b2b205595388d  rules.py`.
2. The test half was scored once with the frozen file (`python3 eval/score.py eval/labels.json test`,
   `python3 eval/swap.py eval/labels.json <seed>`), and the results were committed.
3. `src/legacy.ts` is a line-for-line port with `LEGACY_RULES_SHA1 = '2dd05ac3'`. `golden.test.ts` pins
   that constant, and the golden scripts prove the port matches the Python output.
4. `eval/ablation.py` recomputes the SHA-1 of `eval/rules.py` and stops if it does not match
   `eval/rules.frozen.sha1`; its full variant must also reproduce the committed results exactly.
5. `scripts/numbers.mjs` reads the hash from `eval/rules.frozen.sha1` for the README, and the Results page
   shows it, so every published real-label number names the rule set that produced it.

To check by hand: `sha1sum eval/rules.py` must print the hash in `eval/rules.frozen.sha1`.

Do not edit `eval/rules.py` or `src/legacy.ts` to improve a number. A change there means the held-out test
half has been seen by the new rules, and the published numbers would no longer be a held-out result. If
the frozen rules must move, that is a new evaluation: say why in the pull request, write a new frozen hash,
re-run Evals 1 and 2 and the ablation, regenerate the numbers with `npm run results`, and update every
document that states the old hash.
