# May Contain

**Holds the label print job in Jira when a supplier change adds an allergen, and asks the one person who must answer.**

A supplier emails that soy nuts are now peanuts. Within seconds the cookie's label print job is on hold in Jira with one named owner, and a phone held over the packet draws PEANUT where the label says nothing.

May Contain is an Atlassian Forge app for Jira, Jira Service Management and Assets. It is built for the label coordinator at a small or mid-size food maker.

## Why

In July 2023 a cookie supplier switched a soy-nut ingredient to peanuts. The supplier's lawyer says 11 staff at the retailer got the email; the retailer says its safety lead was never told. The label never changed, and a customer with a peanut allergy died. Fault is disputed ([NBC New York](https://www.nbcnewyork.com/news/national-international/cookie-company-says-it-alerted-stew-leonards-about-recipe-change-before-customers-death/5071186/?amp=1)).

Eleven people were told. Nobody was asked.

This is not a one-off. FDA staff who analysed allergen recalls named "allergen information not carried from an ingredient to the final label, often because a supplier changed its formulation" as the third most common root cause ([Food Safety Magazine](https://food-safety.com/articles/4312-learning-from-fda-food-allergen-recalls-and-reportable-foods)). In 2025, 115 of 251 FDA food and beverage recalls were for undeclared allergens ([Esko](https://www.esko.com/en/blog/fda-food-and-beverage-recalls-2025)).

Recall tools start after the food ships. May Contain starts before the label prints.

## What it does

| Surface | What it does |
| --- | --- |
| **Supplier change** request type (JSM) | Takes the supplier's note as text, a pasted email or a PDF |
| **Change panel** on the request | Shows each field read from the note with its exact quote highlighted, the allergen difference, and every affected product, label and print job |
| **Answer panel** on a held print job | One question, three answers: **Change the label** (with the exact new Contains line), **Reject the ingredient** (replies to the supplier), **Not affected** (reason required, kept for audit) |
| **Send to print** guard | A workflow validator blocks the print job while a question is open, and says who must answer |
| **Labels on hold** page | Every held job, live, with the evidence and the owner; filters by line, supplier and allergen |
| **Label check** page | One button compares every current label with today's recipe: red when an allergen is missing from the Contains line, only in "may contain", or a free-from claim is contradicted; amber for a vague ingredient, an allergen no longer in the recipe or a precautionary line with no recorded reason. Each finding shows the matched words, the ingredient, the rule and its source, and a failing row can open a Label update. Also the register of precautionary lines and claims with their reasons, and a printer's proof check: the proof's ingredient list, Contains line and precautionary line against the approved label and today's recipe (PDF with text, or pasted text) |
| **Allergen matrix** page | Raw material × allergen and product × allergen. Each cell says why (the words, the ingredient, the rule and its source); "?" means the supplier must give a breakdown. Filters by line and supplier, CSV and a printable page, and a per-product customer questionnaire (contains / may contain / not in recipe, with evidence). "Not in recipe" is not a free-from claim |
| **Supplier statements** page | Each ingredient's statement date and review-by date, with overdue and due-soon first. **Request reconfirmation** opens a request in the Supplier changes project asking the supplier to confirm or send the current statement; their reply goes through the same check as any supplier note. It reminds and records; it does not verify suppliers. Also a what-if preview: paste an alternate supplier's statement to see the allergens it adds, the products whose Contains line would change and what to ask first. The preview creates nothing. **Recall watch** lists the FDA undeclared-allergen recalls that name one of your suppliers or are for the same kind of ingredient you buy, and checks any recall notice you paste; a match offers the same reconfirmation request, with the recall named in it. The recalls ship with each release, so the app makes no outside calls |
| **Audit record** page | A record of each change and decision for your auditor: for a date range, every supplier change with the fields read and their quotes, the rule and source, the holds, who answered, when and why, the linked Label update and the release time, plus other recorded decisions. CSV and a printable page |
| **Import** page | Your own ingredients (with statement dates), products, recipes and current labels from CSV, with a documented template and a sample for each. Every row is checked first, with the row, column and problem; nothing is written while any row has a problem. Then run the label check |
| **Packet check** | A phone reads the barcode and the printed ingredient panel and draws what is missing over the packet. No phone? Upload a photo |
| **Settings** and **Results** | Market, refined-oil policy, backup owners, escalation time, custom synonyms; the evaluation, with a re-run on your own labels |
| **Rovo agent, skill and MCP tools** | Read-only: what's on hold and why, who must answer, which products use an ingredient, check an ingredient list; the agent can also preview another supplier's statement |

What makes the hold trustworthy:

- **Quotes or nothing.** The model only reads the note into fields, and each field must be an exact quote from the note. Code checks every quote; a field without one is dropped.
- **The rule table decides.** Allergen names, hidden names (whey → milk, tahini → sesame, anchovy → fish) and exceptions come from a versioned rule table with a source for every rule. The model never decides an allergen.
- **The question is about the difference.** Allergens the label already declares are not news.
- **Unknown is not safe.** A vague new ingredient ("spice blend") holds the job and asks the supplier for a breakdown.
- **"May contain" is not a fix.** If the recipe contains peanut, the app refuses a label that only says "may contain peanuts" (FDA allergen Q&A, D.14).
- **One owner, always.** The label owner, then the last approver, then a recent contributor found through Teamwork Graph, then the line's backup. The panel says why that person was chosen.

It is not a recall tool, not cross-contact management, and it does not judge a whole label against a market's labelling law. It covers allergen declarations.

## Proof

Every number below is written into this file by `scripts/readme-numbers.mjs` from the committed results in `eval/`. CI fails if they differ.

### Real labels

<!-- n:test_labels -->1,322<!-- /n --> real US branded food labels from USDA FoodData Central (public domain). Each prints its own Contains line, which is the answer key. The rules were tuned on a separate half, frozen (sha1 `<!-- n:rules_sha1 -->2dd05ac3<!-- /n -->`) and run once on these.

| | Keyword list | May Contain rules |
| --- | --- | --- |
| Declared allergens found (of <!-- n:test_declared -->2,956<!-- /n -->) | <!-- n:kw_found -->2,765<!-- /n --> (<!-- n:kw_recall -->93.5%<!-- /n -->) | <!-- n:mc_found -->2,897<!-- /n --> (<!-- n:mc_recall -->98.0%<!-- /n -->) |
| Allergens hidden behind another name, found (of <!-- n:hard_declared -->191<!-- /n -->) | <!-- n:kw_hard_found -->0<!-- /n --> | <!-- n:mc_hard_found -->176<!-- /n --> |
| Flags not on the printed Contains line, per 100 labels | <!-- n:kw_extra -->18.9<!-- /n --> | <!-- n:mc_extra -->5.3<!-- /n --> |

### Supplier-change swap test

One ingredient in a real label is replaced by a compound ingredient built from another real label that declares one allergen the first lacks. 3 seeds × 1,000 changes.

| | Keyword list | May Contain rules |
| --- | --- | --- |
| New allergen caught | <!-- n:swap_kw_caught -->76.6% to 81.0%<!-- /n --> | <!-- n:swap_mc_caught -->93.8% to 95.0%<!-- /n --> |
| Other allergens wrongly reported | <!-- n:swap_kw_other -->58 to 68<!-- /n --> | <!-- n:swap_mc_other -->16 to 28<!-- /n --> |

### The model alone

Why not just ask a model? We sent the same test labels to <!-- n:llm_model -->claude-haiku-5-5<!-- /n --> (three runs, temperature 0). It found <!-- n:llm_recall -->99.4%<!-- /n --> of declared allergens, more than the rules, and its extra flags drop to <!-- n:llm_extra_no_oil -->2.8<!-- /n --> per 100 labels once refined-oil soy is set aside. On recall alone the model is as good as the rules.

But it is worse at the job this app does. In the swap test it caught <!-- n:llm_swap_caught -->87.1% to 89.4%<!-- /n --> of the allergens a supplier change added, mostly because it had already flagged them on the unchanged label. It gave a different answer on <!-- n:llm_disagree_labels -->30<!-- /n --> labels (<!-- n:llm_disagree_share -->2.3%<!-- /n -->) across three identical runs, and it cites no source. So the model reads the supplier's note, and the rules decide. Cost of the model alone: <!-- n:llm_cost_1000 -->$0.42<!-- /n --> per 1,000 labels.

### Reading supplier notes

The model's only job is to copy fields out of the note, each with the words it came from. <!-- n:e4_notes -->120<!-- /n --> hand-labelled notes (clear, messy and harmless), <!-- n:e4_test -->80<!-- /n --> held out for testing. The full pipeline made the right hold decision on <!-- n:e4_haiku_correct -->79 to 80<!-- /n --> of them across three Haiku runs (<!-- n:e4_app_correct -->80<!-- /n --> as the app routes long notes; the pattern reader alone gets <!-- n:e4_pattern_correct -->43<!-- /n -->). Fields that are not in the note and reached the panel: <!-- n:e4_halluc -->0<!-- /n -->. Harmless notes wrongly held: <!-- n:e4_harmless_held -->0<!-- /n --> of <!-- n:e4_harmless_n -->20<!-- /n -->. Median <!-- n:e4_p50 -->4.5 s<!-- /n --> per note. Test notes whose decision changed across identical runs: <!-- n:e4_repeat_decision -->1<!-- /n -->. Every miss is listed in `eval/results/eval4_failures.md`.

### The negative result

<!-- n:mc_missed_soy -->33<!-- /n --> of the <!-- n:mc_missed -->59<!-- /n --> misses are soy: makers often declare highly refined soybean oil, which US law exempts. With the **Declare refined oils** setting on, recall rises to <!-- n:ro_recall -->99.2%<!-- /n -->, and extra flags rise to <!-- n:ro_extra -->21.5<!-- /n --> per 100 labels. Both numbers are shown in the app; the trade-off is the user's call.

### More evaluations

- **Recall replay.** <!-- n:recall_events -->36<!-- /n --> FDA undeclared-allergen recall events whose reason names a supplier or vendor. A supplier note could be written from <!-- n:recall_notes -->12<!-- /n --> of them, and the pipeline holds all <!-- n:recall_held -->12<!-- /n -->. <!-- n:recall_no_ingredient -->17<!-- /n --> name no ingredient at all, so no note could catch them. Small numbers: the full table is in `eval/results/eval5_recalls.md`.
- **Packet check.** Synthetic set: <!-- n:packet_images -->44<!-- /n --> <!-- n:packet_kind -->synthetic renders of the demo packets<!-- /n -->. Flat packets: the verdict matched the transcription on <!-- n:packet_flat_same -->12 of 12<!-- /n -->. Unsafe verdicts: <!-- n:packet_unsafe -->0<!-- /n -->; when the photo is too poor, the app shows no verdict rather than a wrong one (<!-- n:packet_grey -->17<!-- /n --> images). Real photos: <!-- n:photo_n -->45<!-- /n --> public photos of real ingredient panels from Open Food Facts, each compared with the ingredient text typed for the same product. The app gave a verdict on <!-- n:photo_verdicts -->16<!-- /n --> and no verdict on <!-- n:photo_grey -->29<!-- /n --> (blurred or small in the frame, another language, or a clear panel that the OCR step lost). <!-- n:photo_same -->10 of 16<!-- /n --> verdicts listed exactly the allergens of the typed text. Unsafe verdicts (an allergen missing): <!-- n:photo_unsafe -->3<!-- /n -->. On <!-- n:photo_unsafe_ref -->2<!-- /n --> of them the photo was read right and the reference was wrong (the rules engine took a "may contain" sentence in the typed text for ingredients); <!-- n:photo_unsafe_ocr -->1<!-- /n --> came from the photo reading, where OCR lost the bottom half of a blurred panel. Verdicts with an extra allergen: <!-- n:photo_extra -->3<!-- /n -->. Every miss: `eval/results/eval8_real_photos.md`.
- **Soak.** <!-- n:soak_notes -->525<!-- /n --> notes sent in a burst through the full pipeline on a development site: median <!-- n:soak_p50 -->10.9<!-- /n --> s from send to hold or pass (p95 <!-- n:soak_p95 -->221.3<!-- /n --> s), <!-- n:soak_errors -->0<!-- /n --> errors, <!-- n:soak_lost -->0<!-- /n --> lost, <!-- n:soak_twice -->0<!-- /n --> notes processed twice, <!-- n:soak_dup_holds -->0<!-- /n --> duplicate holds. The burst exceeds the model's per-minute limit, so busy notes wait and retry; <!-- n:soak_fallback -->5<!-- /n --> were read by the pattern reader, and <!-- n:soak_wrong -->0<!-- /n --> ended with a different outcome than expected.

Scripts: `eval/score.py`, `eval/swap.py`, `eval/eval3_llm.py`, `eval/eval4_extraction.ts`, `eval/eval5_recalls.ts`, `eval/eval6_packets/`, `eval/eval8_real_photos.mjs`, `eval/soak.py`, `eval/ablation.py`, `eval/eval7_recall_study.ts`. The in-app **Results** page reads the same files.

### Ablation

`eval/ablation.py` switches off one part of the frozen rules at a time and reruns both tests above. Without hidden names, recall falls from <!-- n:mc_recall -->98.0%<!-- /n --> to <!-- n:abl_nohidden_recall -->92.0%<!-- /n --> and the swap test catches <!-- n:abl_nohidden_swap -->84.6% to 87.5%<!-- /n --> of new allergens instead of <!-- n:swap_mc_caught -->93.8% to 95.0%<!-- /n -->. Without exceptions, extra flags rise from <!-- n:mc_extra -->5.3<!-- /n --> to <!-- n:abl_noexc_extra -->10.3<!-- /n --> per 100 labels. Without word boundaries, extra flags rise to <!-- n:abl_nobound_extra -->21.0<!-- /n --> per 100 labels and the swap test reports <!-- n:abl_nobound_swap_other -->94 to 123<!-- /n --> other allergens. The full table is in `eval/results/ablation.md`.

### Why recalls happen

`eval/eval7_recall_study.ts` reads all <!-- n:rs_records -->6,416<!-- /n --> openFDA food recall records whose reason says "undeclared" and keeps the <!-- n:rs_events -->2,160<!-- /n --> recall events about allergens (<!-- n:rs_years -->2008 to 2026<!-- /n -->). Milk is named in <!-- n:rs_milk -->800<!-- /n --> of them (<!-- n:rs_milk_share -->37%<!-- /n -->). Only <!-- n:rs_stated -->287<!-- /n --> events (<!-- n:rs_stated_pct -->13.3%<!-- /n -->) say why it happened. Of those, <!-- n:rs_packaging -->128<!-- /n --> were the wrong package or label, <!-- n:rs_label -->104<!-- /n --> a label that left the allergen out, <!-- n:rs_supplier -->39<!-- /n --> a supplier or supplied ingredient, <!-- n:rs_recipe -->10<!-- /n --> a recipe change and <!-- n:rs_cross -->6<!-- /n --> cross-contact. <!-- n:rs_covered -->281<!-- /n --> name a cause that one of the app's checks looks for (packet check, label check, proof check, supplier change hold); cross-contact is not checked. That is a kind of failure, not a claim the app would have stopped them. The causes come from plain phrase rules; on <!-- n:rs_audit_n -->100<!-- /n --> events read by a person, the rules gave the same cause for <!-- n:rs_audit_agree -->92<!-- /n -->. Most records never say why, which is one reason the app keeps its own audit record. Full tables, every event and its matched words: `eval/results/eval7_recall_study.md` and `.json`.

## How it is built

```mermaid
flowchart LR
  N[Supplier note] --> R[JSM request]
  R --> Q[Queue]
  Q --> X[Model reads fields with quotes]
  X --> V[Quote check]
  V --> M[Match ingredient]
  M --> D[Rules: allergen difference]
  D --> I[Impact: products, labels, print jobs]
  I --> H[Hold: issue property, status, owner, comment]
  H --> G[Send to print validator]
  H --> L[Labels on hold page, live]
```

- **Forge modules:** Jira issue panels, issue glance, global page, admin pages, workflow validator, custom fields, entity property, triggers, queues, scheduled jobs, Forge SQL, KVS, Object Store, Realtime, Forge LLM, Rovo agent, actions, skill and MCP.
- **Data:** the demo writes suppliers, ingredients, recipes and label versions to an Assets schema the app creates (so people can browse the supply chain) and to Forge SQL, which the pipeline reads. Holds, answers and the audit trail live in Forge SQL; answers and events are insert-only.
- **The model's one job** is reading a messy note into fields, each with its quote. Allergen decisions come only from `packages/rules`, a pure TypeScript package with its own tests and a golden test against the frozen evaluation rules.

More: [architecture](docs/architecture.md), [data handling](docs/data-handling.md), [testing](docs/testing.md), [accessibility](docs/accessibility.md), [spikes](docs/spikes.md), [skill for outside agents](docs/skill.md).

## Install and first use

You need Jira Cloud with Jira Service Management (its Free plan is enough). Assets and Rovo are optional. A Jira admin does the setup; anyone May Contain asks can answer.

1. **Install** from the install link as a Jira admin. Until the public link is published, ask for access with a [GitHub issue](https://github.com/Prashant-thakur77/may-contain/issues).
2. **Open Apps → May Contain** and click **Set up with my own data**. It creates two projects and nothing else: **Supplier changes** (a service project where supplier notes arrive) and **Label print** (print jobs, with **Send to print** blocked while a question is open). You become the default backup owner.
3. **Import your data** on the Import page, in this order: ingredients and supplier statements, products, recipes, current labels, print jobs. Each file has a template and a sample; every row is checked first, and nothing is written while a row has a problem. Columns, examples and every error message: [docs/import-formats.md](docs/import-formats.md). Template files: [docs/import-templates/](docs/import-templates/).
4. **Settings**: choose your market and a backup owner for each product line (search by name), then run the self-test.
5. **Label check**: compare every current label with today's recipe and fix what it finds.
6. **Let suppliers write in**: add the Supplier change request type to a portal group, or connect an email address to the Supplier changes project. To test, paste a note on the Start page.

A note that adds an allergen a printed label does not declare puts that product's open print jobs On hold and asks one named person. A harmless note passes, and the request says why.

Tried the demo first? **Keep the projects, remove the demo data** switches the same projects to your own data. Neither that nor **Remove demo** deletes anything you imported.

The full guide, with what you should see at each step and what to do when a step is skipped: [docs/install.md](docs/install.md).

## Try it

1. Install the app on a Jira site with Jira Service Management.
2. Open **Apps → May Contain** and click **Build the Hartwell Bakehouse demo** (about a minute). It creates a fictional bakery: a Supplier changes service project, a Label print project with print jobs, and the supplier data. **Remove demo** deletes all of it.
3. Click **Send a supplier change → Peanut swap**. Within about 20 seconds two print jobs go **On hold**, with you as the owner.
4. Open the held print job and try **Send to print**: Jira blocks it and says why.
5. In the May Contain panel, try to fix the label with "may contain peanuts" only: refused. Accept the proposed Contains line: a linked Label update is created, and the job stays held until it is done.
6. Scan the QR code on the panel with a phone, or **upload a photo** of the sample card from the welcome page: PEANUT is shown as not declared.
7. Send the **Harmless change**: nothing is held, and the reason is posted.

For screenshots, **Settings → Film data** adds 28 more products and nine holds of different ages; they send no notifications, and **Remove demo** deletes them too.

The full manual test, with expected results, is in [docs/testing.md](docs/testing.md).

## Development

```sh
npm install
npm test                                  # backend, rules and UI unit tests
npm run test:e2e -w @may-contain/ui       # Playwright with axe, light and dark
npm run test:scan -w @may-contain/ui      # packet check with a fake camera
npm run golden -w @may-contain/rules      # rules vs the frozen Python rules on 2,645 labels
npm run build:ui && npx forge deploy      # build the Custom UI, then deploy to development
npm run deploy:release -- staging         # staging or production, without the development trigger
node scripts/collect-results.mjs          # Results page data from eval/results
node scripts/readme-numbers.mjs           # README numbers from eval/results
```

Requires Node 24 and the Forge CLI (`npx forge`).

## Licence

MIT, see [LICENSE](LICENSE). The licences of the packages and data the app and the website ship are in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
