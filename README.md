# May Contain

**Holds the label print job in Jira when a supplier change adds an allergen, and asks one named person to answer.**

A supplier emails that soy nuts are now peanuts. Seconds after the request arrives, the cookie's label print job is on hold in Jira with one named owner, and a phone held over the packet draws PEANUT where the label says nothing.

May Contain is an Atlassian Forge app for Jira, Jira Service Management and Assets. It is built for the label coordinator or quality lead at a small or mid-size food maker, and it covers one thing: whether the allergens on a label still match the recipe after a supplier changes an ingredient.

![Labels on hold: two print jobs stopped by one supplier note, each with the supplier's words and the person asked](site/public/screens/demo-2-holds.webp)

- Website: https://may-contain.prashantthakur.dev
- Film, about four and a half minutes: https://youtu.be/GYucFewAaUY
- Install on Jira Cloud: [install link](https://developer.atlassian.com/console/install/499bee4f-5bd8-4660-b637-a9b307814232?signature=AYABeBYxA77OCIQ3mVmsmR4C5dcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBCiuu2cuIG2HMpoReO6JPhAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMcpW8WvHJcvLxwtCAIBEIA7%2FUsFZ272hgwAkk%2BUQNyyFsupBtyorPB9MYmd0hyg7cEJfwCyZ36khYhq3n5jTGavb8XDtuG44H4JjZ0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHaUcQs%2FaBN790WxkSSnqsGAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMW3mh5ggA51dA0dyCAgEQgDv2u%2F7R4te0C%2FmtoH4THp7vwLk372Hk5csYO%2BG%2BysKZBJiK4H7ZJBJM3KhD%2BFsqnbgHu0OlsdgPaeotyQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASzT9OE4sETC5EYzz%2FEcw38AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyxBYUSoQLy6BvLHewCARCAO%2BSXtpRx%2BkcCgzwNYHcVC2UFsmlrBmtp%2Brd8uDCcmG%2Bupcf31vMtpJwpj3NunuxNmiJ83l%2BH3q5Qq4G2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAAN8aZm%2BB5Zn6XSheh%2Fhou3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIe8DKTUnv23o9V2xKp26ENqJSjNM%2Fv0y89ffxvqISJmTA%2Bi1uzBtmiR9KHaXvARB%2B9x%2FHeDGAv%2B4TrsqTyks%2FBuuA%3D&product=jira) (free, for a Jira admin)
- Install and first use: [docs/install.md](docs/install.md), or the [Get started](https://may-contain.prashantthakur.dev/get-started) page
- Help: [Support](https://may-contain.prashantthakur.dev/support), [Changelog](https://may-contain.prashantthakur.dev/changelog) ([CHANGELOG.md](CHANGELOG.md)), [Research](https://may-contain.prashantthakur.dev/research)

## Quick facts

| | |
| --- | --- |
| Allergens hidden behind another name, found on held-out real labels | <!-- n:mc_hard_found -->176<!-- /n --> of <!-- n:hard_declared -->191<!-- /n -->. "Hidden" means a declared allergen that a keyword list misses, so the keyword list finds <!-- n:kw_hard_found -->0<!-- /n --> by definition |
| Declared allergens found | <!-- n:mc_recall -->98.0%<!-- /n --> vs <!-- n:kw_recall -->93.5%<!-- /n --> for a keyword list, on <!-- n:test_labels -->1,322<!-- /n --> labels the rules never saw |
| New allergens caught in the supplier-swap test | <!-- n:swap_mc_caught -->93.8% to 95.0%<!-- /n --> (a model on its own: <!-- n:llm_swap_caught -->87.1% to 89.4%<!-- /n -->) |
| Fields invented by the model that reached the panel | <!-- n:e4_halluc -->0<!-- /n --> across the <!-- n:e4_test -->80<!-- /n --> held-out test notes |
| Median time from supplier note to hold or pass, burst of <!-- n:soak_notes -->525<!-- /n --> notes | <!-- n:soak_p50 -->10.9<!-- /n --> s, with <!-- n:soak_errors -->0<!-- /n --> errors and <!-- n:soak_lost -->0<!-- /n --> lost |
| Outside calls from the app | None: the manifest has no external permissions. The release build is eligible for Runs on Atlassian |

Every evaluation number in this file sits between `<!-- n:… -->` markers and is written by `scripts/readme-numbers.mjs` from the committed results in `eval/`; CI fails if they drift. The real-label numbers (the first three rows) measure the frozen evaluation rules in `eval/rules.py`. The app runs the YAML rule tables in `packages/rules`, a later version that finds <!-- n:v2_recall -->99.1%<!-- /n --> on the same labels (see [Real labels](#real-labels) and [Two rule sets](docs/rules-format.md#two-rule-sets-the-yaml-tables-and-the-frozen-evaluation-rules)).

## Contents

- [The problem](#the-problem)
- [What May Contain does](#what-may-contain-does)
- [Key features](#key-features)
- [How it works](#how-it-works)
  - [Architecture](#architecture)
  - [The supplier change pipeline, step by step](#the-supplier-change-pipeline-step-by-step)
  - [Who gets asked](#who-gets-asked)
  - [The packet check pipeline](#the-packet-check-pipeline)
- [Technical highlights](#technical-highlights)
- [Models, rules and frameworks](#models-rules-and-frameworks)
- [Proof](#proof)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Performance](#performance)
- [Privacy and security](#privacy-and-security)
- [Limits](#limits)
- [Roadmap](#roadmap)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)
- [Development](#development)
- [Contributing](#contributing)
- [Licence](#licence)

## The problem

In July 2023 a cookie supplier switched a soy-nut ingredient to peanuts. The supplier's lawyer says 11 staff at the retailer got the email; the retailer says its safety lead was never told. The label never changed, and a customer with a peanut allergy died. Fault is disputed ([NBC New York](https://www.nbcnewyork.com/news/national-international/cookie-company-says-it-alerted-stew-leonards-about-recipe-change-before-customers-death/5071186/?amp=1)).

Eleven people were told. Nobody was asked.

It is not a one-off. FDA staff who analysed allergen recalls ranked "failure to carry forward allergen information from an ingredient to the final product label" as the third most common cause, in some cases because a supplier had changed its formulation ([Food Safety Magazine](https://food-safety.com/articles/4312-learning-from-fda-food-allergen-recalls-and-reportable-foods)). Esko counted 115 undeclared-allergen recalls among 251 FDA food and beverage recalls in 2025 ([Esko](https://www.esko.com/en/blog/fda-food-and-beverage-recalls-2025)).

We classified every undeclared-allergen recall in openFDA with phrase rules and checked a sample by hand ([Why recalls happen](#why-recalls-happen)): <!-- n:rs_records -->6,416<!-- /n --> records, <!-- n:rs_events -->2,160<!-- /n --> allergen recall events from <!-- n:rs_years -->2008 to 2026<!-- /n -->. Only <!-- n:rs_stated_pct -->13.3%<!-- /n --> say why it happened, and of those <!-- n:rs_stated -->287<!-- /n -->, <!-- n:rs_covered -->281<!-- /n --> name a kind of failure one of this app's checks looks for. That is a kind of failure, not a claim that the app would have stopped them.

Why it keeps happening at small and mid-size food makers:

| Where the information lives | Who sees it | What goes wrong |
| --- | --- | --- |
| The supplier's note (email, PDF statement, portal message) | Purchasing, sometimes quality, often a shared inbox | It is read and forwarded, and nobody owns the answer |
| The recipe (spreadsheet or ERP) | R&D or quality | It is not linked to the label versions that are printing |
| The label artwork and print queue | The label coordinator, the printer | The print run goes ahead with the old Contains line |

Recall tools start after the food ships. May Contain starts before the label prints.

## What May Contain does

| Surface | What it does |
| --- | --- |
| **Supplier change** request type (JSM) | Takes the supplier's note as text, a pasted email, or a PDF, Word or Excel file |
| **Change panel** on the request | Shows each field read from the note with its exact quote highlighted, any dropped fields, the allergen difference, and every affected product, label and print job |
| **Answer panel** on a held print job | One question, three answers: **Change the label** (with the new Contains line), **Reject the ingredient** (replies to the supplier), **Not affected** (reason required, kept for audit) |
| **Send to print** guard | A workflow validator refuses that step in Jira while a question is open, and says who must answer. A print job nobody has checked is refused too. It controls the Jira step, not the printer |
| **Labels on hold** page | Every held job, live, with the evidence and the owner; filters by line, supplier and allergen |
| **Goods in** page | Someone at the loading dock photographs the bag, or types its label. The app finds the item by its code and compares the bag with the supplier statement on file. An allergen nobody announced opens a supplier change, and the print jobs that use the ingredient are held |
| **Line plan** page | The run order on a shared line that needs the fewest full allergen cleans, with the reason for each clean. When a change brings an allergen the line has never had, it names the neighbouring products whose own recipes did not change |
| **Hold drill** page | A fire drill: a made-up change goes to the person a real one would reach, marked as practice. It records how long the answer took and which affected labels were missed, and lists labels that would reach nobody but the admin |
| **Label check** page | One button compares every current label with today's recipe. Red when an allergen is missing from the Contains line, only in "may contain", or a free-from or gluten-free claim is contradicted. Amber for a vague ingredient, an allergen no longer in the recipe, a precautionary line that names an ingredient allergen, names no allergen or has no recorded reason, and gluten-free with oats. Each finding shows the matched words, the ingredient, the rule and its source, and a failing row can open a Label update. Also the register of precautionary lines and claims with their reasons, and a printer's proof check: the proof's ingredient list, Contains line and precautionary line against the approved label and today's recipe (PDF with text, or pasted text) |
| **Allergen matrix** page | Raw material × allergen and product × allergen. Each cell says why (the words, the ingredient, the rule and its source); "?" means the supplier must give a breakdown. Filters by line and supplier, CSV and a printable page, and a per-product customer questionnaire (contains / may contain / not in recipe, with evidence). "Not in recipe" is not a free-from claim |
| **Supplier statements** page | Each ingredient's statement date and review-by date, with overdue and due-soon first. **Request reconfirmation** opens a request in the Supplier changes project asking the supplier to confirm or send the current statement; when a coordinator checks the reply, it goes through the same pipeline as any supplier note. It reminds and records; it does not verify suppliers. Also a what-if preview: paste an alternate supplier's statement to see the allergens it adds, the products whose Contains line would change and what to ask first. The preview creates nothing |
| **Recall watch** (on Supplier statements) | Lists the FDA undeclared-allergen recalls that name one of your suppliers or are for the same kind of ingredient you buy, and checks any recall notice you paste; a match offers the same reconfirmation request, with the recall named in it. The recalls ship with each release, so the app makes no outside calls |
| **Audit record** page | A record of each change and decision for your auditor: for a date range, every supplier change with the fields read and their quotes, the rule and source, the holds, who answered, when and why, the linked Label update and the release time, plus other recorded decisions. CSV and a printable page |
| **Import** page | Your own ingredients (with statement dates), products, recipes, current labels and print jobs from CSV, with a documented template and a sample for each. Every row is checked first, with the row, column and problem; nothing is written while any row has a problem |
| **Packet check** | A phone reads the barcode and the printed ingredient panel and draws what is missing over the packet. No phone? Upload a photo or paste the text |
| **Settings** and **Results** | Market, refined-oil policy, backup owners, escalation time, trusted supplier domains, custom synonyms; the evaluation, with a re-run on your own labels |
| **Rovo agent, skill and MCP tools** | Answers: what's on hold and why, who must answer, which products use an ingredient, check an ingredient list, check a recall notice, plan a line's run order, preview another supplier's statement, which labels disagree with today's recipe, which supplier statements are due. Acts, after the person confirms each step in Rovo: files a supplier's email as a change, checks a delivered bag (and opens a change if it adds an allergen), starts a hold drill. It can never answer or release a hold, and the MCP tools stay read-only |
| **Command line and local MCP server** ([packages/cli](packages/cli)) | The same rules package outside Jira: check an ingredient list, compare a supplier's old and new list, check a label against a recipe, propose a Contains line, plan a line's run order, build an allergen matrix for a whole range. One command starts a local MCP server with seven read-only tools, for any MCP client on your own machine |

It is not a recall tool and it does not judge a whole label against a market's labelling law. The line plan works from recipes: it does not check that a clean was done, and it does not replace your cross-contact controls.

## Key features

- A hold, not a report. The affected print job moves to On hold, the app's hold field is set, and a workflow validator refuses **Send to print** until the question is answered. The message in Jira names the person who must answer.
- Quotes or nothing. The model only copies fields out of the note, and each field must be an exact quote from it. Code checks every quote against the source text; a field without one is dropped, never feeds a decision, and is shown in the change panel marked as dropped.
- A versioned rule table decides. Allergen names, hidden names (whey → milk, tahini → sesame, anchovy → fish, praline → tree nut) and exceptions (wheat glucose syrup in the EU and UK, fully refined soybean oil in the US, EU and UK) come from `packages/rules`, with a source on every row. The model never decides an allergen. How each decision is made: [docs/how-it-decides.md](docs/how-it-decides.md).
- Five markets, one per site. US (9 major allergens, the 2025 tree nut list), EU and UK (14 allergens, declared by emphasis in the ingredient list), Canada (priority allergens including mustard and sesame) and Australia/New Zealand (PEAL).
- The question is about the difference. Allergens the label already declares are not news; only what the change adds is asked about.
- Nothing is passed unread. If part of a note could not be read (a scan, a photo, a file over the limit), the request says which part and waits for a person to paste the text or record what they checked.
- The same note twice is one question. A repeat points to the first request instead of holding the jobs again.
- Unknown is not a pass. A vague new ingredient ("spice blend", "natural flavour") holds the job, and the question asks the owner to get a breakdown from the supplier. The app sends nothing to the supplier by itself.
- "May contain" is not a fix. If the recipe contains peanut, the app refuses a label that only says "may contain peanuts" (FDA allergen Q&A, D.14, in the US; Regulation (EU) 1169/2011 Article 21 in the EU).
- One named owner, with a reason. The panel says why that person was chosen, and an unanswered hold escalates to a backup after the time you set. If no rule finds anyone, the hold is still created, goes to the Jira admin who set up May Contain (or, failing that, any Jira admin can answer it), and the panel and Labels on hold say "No owner found: set a backup in Settings" with a link.
- Phone packet check. Barcode and ingredient panel are read on the device (zxing-wasm and tesseract.js, bundled), with a confidence gate: a poor photo gets no verdict instead of a wrong one.
- It checks what arrived, not only what was announced. The goods-in check reads the delivered bag and compares it with the statement on file, because the warning email can miss everyone, or never be sent.
- It looks past the recipe. The line plan finds an order with the fewest full cleans (proved against every possible order in the tests) and names the neighbours a new allergen reaches.
- It can be practised. A hold drill measures how fast the right person answers before a real change does.
- Recall watch. FDA allergen recalls matched to your own suppliers and ingredients, plus any pasted notice, without any outside call from the app.
- Your own data. CSV import for ingredients, products, recipes, labels and print jobs, checked row by row before anything is written ([docs/import-formats.md](docs/import-formats.md)).
- An audit record of every change, quote, rule, hold, answer and release. Answers and pipeline events are insert-only in Forge SQL.
- Rovo and MCP. Ask "what's on hold?" in Rovo chat, or call the read-only tools from an outside agent ([docs/skill.md](docs/skill.md)). The agent can also file a supplier's email, check a delivered bag and start a drill, each only after the person confirms it; a hold is still answered only by a person, in the panel.
- Outside Jira. A command line tool and a local MCP server run the same rule table on your own machine, for a buyer's spreadsheet or an engineer's script ([packages/cli](packages/cli)).
- Accessibility. Light and dark themes and keyboard paths, with axe checks on every screen, targeting WCAG 2.2 AA ([docs/accessibility.md](docs/accessibility.md)).

## How it works

### Architecture

```mermaid
flowchart LR
  subgraph JSM["Jira Service Management"]
    N[Supplier note<br/>portal, email or file] --> R[Supplier change request]
  end
  subgraph Forge["Forge app (Node 24, runs on Atlassian)"]
    T[Trigger mc-on-issue] --> Q[[Queue mc-change]]
    S[In-app Send button] --> Q
    Q --> C[Consumer: read, verify, match, decide, act]
    C --> LLM[Forge LLM<br/>copies quoted fields]
    C --> RULES[packages/rules<br/>allergen decisions]
    C --> SQL[(Forge SQL<br/>recipes, labels, holds, audit)]
    C --> TG[Jira history and Teamwork Graph<br/>owner candidates]
    KVS[(KVS<br/>settings)] -.-> C
  end
  subgraph Jira["Jira"]
    H[Print job: On hold<br/>hold field, comment, owner]
    V{{Validator mc-print-gate<br/>blocks Send to print}}
    P[Answer panel]
  end
  R --> T
  C --> H
  H --> V
  P -->|Change the label / Reject / Not affected| SQL
  A[(Assets<br/>demo supply chain)] -.->|hourly: ingredient statements| SQL
  ROVO[Rovo agent and MCP] --> SQL
  PHONE[Phone packet check<br/>OCR + barcode on device] --> RULES
```

The module map and data model are in [docs/architecture.md](docs/architecture.md); every resolver, with its inputs and who may call it, is in [docs/api.md](docs/api.md).

### The supplier change pipeline, step by step

1. **Intake.** A supplier note arrives as a JSM request in the app's Supplier changes project (portal form, email channel, or the app's own Send button). The `avi:jira:created:issue` trigger puts the request on the queue; the app's own Send button queues it at once. The consumer then writes a `supplier_change` row with an idempotency key (a hash of the normalised note), so a note is processed once even if the event arrives twice.
2. **Queue.** The `mc-change` consumer has up to 900 s. When the model is busy or rate-limited, the note is put back on the queue and retried up to three times, waiting longer each time.
3. **Text.** The request summary and description, text attachments, Word and Excel files (up to 5 MB) and the text layer of PDFs (up to 5 MB, first 20 pages) are joined into one source text. Anything that could not be read is listed on the request, and the change cannot pass until a person has dealt with it.
4. **Extract.** Forge LLM reads the text into a fixed schema: supplier, item, old ingredient, new ingredient, effective date, each with the exact words it came from. Notes up to 2,000 characters go to `claude-haiku-5-5`, longer ones to `claude-sonnet-5-5`. If the model stays busy after the retries, or its output fails validation after one repair, a pattern reader fills what it can.
5. **Verify.** `src/pipeline/verify.ts` checks every quote against the source text, and that the value sits inside its quote. A field that fails is dropped; the panel shows what was kept and what was dropped.
6. **Match.** The item is matched to an ingredient on file: exact item code, then supplier and exact name. An every-word match within the supplier, or a fuzzy name match, is used too, but the hold then asks a person to confirm the item.
7. **Decide.** The old and new ingredient statements go through the rules package. The result is the allergen difference: added, removed (no longer in the recipe but still declared, noted and not held) and unknown (a vague ingredient that needs a breakdown).
8. **Impact.** Forge SQL finds every product whose recipe uses the ingredient, its current label version and its open print jobs (Draft, Ready or On hold). The rules read compound ingredients inside the label text, and the printed Contains line is compared with what the recipe now needs. What the note itself names is compared too, so a change already entered in the recipe is still checked against every label.
9. **Act.** For each print job whose label no longer declares everything: the hold issue property, the Allergen hold field, the On hold status, assignment to the owner, one comment and one notification. A change with nothing new to declare, or with no print job scheduled, holds nothing and the request gets a comment saying why.
10. **Answer.** The owner answers in the panel. **Change the label** creates a linked Label update with the new Contains line, and the job is released when that is done. **Reject** replies to the supplier on the request and releases the job. **Not affected** needs a reason. Every answer is an insert-only row in the `answer` table.

Every stage, with the code that runs it: [docs/how-it-decides.md](docs/how-it-decides.md).

### Who gets asked

The owner is chosen in this order, and the panel says which rule picked them:

1. the label version's owner on file (set by the demo or by Import), if that account is an active person;
2. the last person who moved this print job or its label to Ready, Approved or Printed in the last 90 days, read from the Jira issue history;
3. a recent contributor, scored from the issue history and Teamwork Graph (approvals, edits, comments, teammates of the line backup);
4. the product line's backup owner from Settings;
5. the site's default backup owner;
6. the Jira admin who set up May Contain, if that account is an active person; the hold says "No owner found: set a backup in Settings";
7. nobody: the hold is still created and any Jira admin can answer it, with the same "No owner found" note and a link to Settings.

If nobody answers within the escalation time (checked every five minutes), the job is reassigned to the backup, and both are notified. The backup is the line's backup, else the default backup, else a Teamwork Graph teammate of the owner.

### The packet check pipeline

1. The QR code on the answer panel (or the link on the Start page) opens the packet check on a phone.
2. The camera finds the barcode (BarcodeDetector where the browser has it, zxing-wasm otherwise) and looks up the product's current label.
3. A guide box and a sharpness and stillness check wait for a usable frame.
4. tesseract.js reads the ingredient panel on the device. The OCR files ship with the app, so nothing is fetched from outside at run time.
5. The text is cleaned, cut to the ingredient list and Contains line, and run through the same rules package.
6. Missing allergens are drawn next to the Contains line on the live picture. Below the confidence gate, the page shows no verdict and offers a better photo, an upload, or pasted text.
7. **Report to owner** saves the text (and the photo only if the user ticks **Save photo (30 days)**) and, when the check was opened from a print job, comments on that job.

Details: [docs/packet-check.md](docs/packet-check.md).

## Technical highlights

### A model for copying, rules for deciding

Supplier notes are messy: forwarded email chains, PDFs, half sentences. Reading them into fields is what a language model is good at. Deciding whether "praline" means tree nuts in the US is not: it is a lookup with a legal source. So the model's output is treated as a claim to check. Each field carries its quote, `verify.ts` finds the quote in the source text (after Unicode, whitespace, case, quote and dash normalisation), and a field without a matching quote never reaches a decision. On the <!-- n:e4_test -->80<!-- /n --> held-out test notes, <!-- n:e4_halluc -->0<!-- /n --> invented fields reached the panel.

### Why the rules beat a model on this job

A model on its own finds more declared allergens on a single label (<!-- n:llm_recall -->99.4%<!-- /n -->), but this app's job is the difference a change makes. In the swap test the model caught <!-- n:llm_swap_caught -->87.1% to 89.4%<!-- /n --> of added allergens, mostly because it had already flagged them on the unchanged label. It gave different answers on <!-- n:llm_disagree_labels -->30<!-- /n --> labels across identical runs, and it cites no source. The frozen rules caught <!-- n:swap_mc_caught -->93.8% to 95.0%<!-- /n -->, give the same answer every time, and cite a source for every hit.

### Word boundaries, hidden names and exceptions

The ablation shows what each part of the frozen rules is worth: without hidden names recall falls to <!-- n:abl_nohidden_recall -->92.0%<!-- /n -->; without exceptions extra flags rise to <!-- n:abl_noexc_extra -->10.3<!-- /n --> per 100 labels; without word boundaries ("butternut" is not butter) extra flags reach <!-- n:abl_nobound_extra -->21.0<!-- /n --> per 100 labels.

### A difference, not a verdict

The app never says a label is right. It says what a change adds that the printed label does not declare, which is a narrower claim that can be checked.

### No outside calls

The FDA recalls for Recall watch are fetched on the developer's machine at release time by `scripts/recall-snapshot.mjs` and ship inside the app, so the manifest has no external permissions. `scripts/deploy-release.mjs` leaves out the development-only web trigger, so the release build is eligible for Runs on Atlassian.

### Processed once

Triggers can arrive late or twice. The idempotency key on intake, a unique key on each hold (change, print job, allergen), and insert-only answer and event tables keep one note to one set of holds. In the soak of <!-- n:soak_notes -->525<!-- /n --> notes, <!-- n:soak_twice -->0<!-- /n --> were processed twice and there were <!-- n:soak_dup_holds -->0<!-- /n --> duplicate holds.

## Models, rules and frameworks

| Part | What it does | Runs on |
| --- | --- | --- |
| Forge LLM, `claude-haiku-5-5` (notes up to 2,000 characters) and `claude-sonnet-5-5` (longer notes) | Copies supplier, item and ingredient fields out of a note, each with its quote | Atlassian (Forge LLM) |
| Pattern reader (`src/llm/extract.ts`) | Fallback reader when the model stays busy after retries, or its output fails validation | Forge function |
| `packages/rules` | Allergen names, hidden names, exceptions and sources for US, EU, UK, CA and ANZ; label parsing; ingredient trees inside label text | Forge function and the browser |
| Forge SQL | Ingredients, recipes, label versions, print jobs, holds, answers, audit | Atlassian |
| Jira Assets | The demo's suppliers, ingredients, recipes, products and label versions as browsable objects | Atlassian |
| Jira issue history and Teamwork Graph | Approvals and edits from the history; comments, teams and activity from the Graph; for choosing the owner | Atlassian |
| Forge KVS, Object Store, Realtime, queues, scheduled triggers | Settings, saved photos, live hold list, processing, escalation | Atlassian |
| Rovo agent, actions, skill and MCP | Questions and read-only tools; three actions the person confirms (file a note, check a bag, start a drill) | Atlassian |
| `packages/cli` (npm package) | Command line tool and local stdio MCP server over the rules package | The user's own machine |
| tesseract.js + `eng.traineddata` | Reads the ingredient panel | The user's browser |
| zxing-wasm / BarcodeDetector | Reads the barcode | The user's browser |
| React (Custom UI), Atlaskit tokens | All app screens | The user's browser |
| unpdf (PDF.js) | Text layer of PDF attachments and printer's proofs | Forge function |

## Proof

Every number below is written into this file by `scripts/readme-numbers.mjs` from the committed results in `eval/`. CI fails if they differ. The test plan, with how each evaluation is run and what counts as a pass, is in [docs/testing.md](docs/testing.md).

### Real labels

<!-- n:test_labels -->1,322<!-- /n --> real US branded food labels from USDA FoodData Central (public domain). Each prints its own Contains line, which is the answer key. The rules were tuned on a separate half, frozen (sha1 `<!-- n:rules_sha1 -->2dd05ac3<!-- /n -->`) and then scored on these. These are the frozen evaluation rules in `eval/rules.py` (US only). The tables the app runs are a later version, improved on the development half and then run on this half once.

| | Keyword list | Frozen rules | Tables in the app |
| --- | --- | --- | --- |
| Declared allergens found (of <!-- n:test_declared -->2,956<!-- /n -->) | <!-- n:kw_found -->2,765<!-- /n --> (<!-- n:kw_recall -->93.5%<!-- /n -->) | <!-- n:mc_found -->2,897<!-- /n --> (<!-- n:mc_recall -->98.0%<!-- /n -->) | <!-- n:v2_found -->2,928<!-- /n --> (<!-- n:v2_recall -->99.1%<!-- /n -->) |
| Allergens hidden behind another name, found (of <!-- n:hard_declared -->191<!-- /n -->) | <!-- n:kw_hard_found -->0<!-- /n -->, by definition | <!-- n:mc_hard_found -->176<!-- /n --> | <!-- n:v2_hard_found -->178<!-- /n --> |
| Flags not on the printed Contains line, per 100 labels | <!-- n:kw_extra -->18.9<!-- /n --> | <!-- n:mc_extra -->5.3<!-- /n --> | <!-- n:v2_extra -->2.9<!-- /n --> |

The frozen rules stay the headline because they were fixed before this half was opened. The swap test, the model comparison and the ablation below use them.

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

The model's only job is to copy fields out of the note, each with the words it came from. <!-- n:e4_notes -->120<!-- /n --> synthetic notes for the demo catalogue, labelled by hand (clear, messy and harmless), <!-- n:e4_test -->80<!-- /n --> held out for testing. The full pipeline made the right hold decision on <!-- n:e4_haiku_correct -->79 to 80<!-- /n --> of them across three Haiku runs (<!-- n:e4_app_correct -->80<!-- /n --> as the app routes long notes; the pattern reader alone gets <!-- n:e4_pattern_correct -->43<!-- /n -->). Fields that are not in the note and reached the panel: <!-- n:e4_halluc -->0<!-- /n -->. Harmless notes wrongly held: <!-- n:e4_harmless_held -->0<!-- /n --> of <!-- n:e4_harmless_n -->20<!-- /n -->. Median <!-- n:e4_p50 -->4.5 s<!-- /n --> per note. Test notes whose decision changed across identical runs: <!-- n:e4_repeat_decision -->1<!-- /n -->. Every miss is listed in `eval/results/eval4_failures.md`.

### The negative result

<!-- n:mc_missed_soy -->33<!-- /n --> of the <!-- n:mc_missed -->59<!-- /n --> misses are soy. Many misses are labels that declare highly refined soybean or peanut oil, which US law exempts. With the **Declare refined oils** setting on, misses fall to <!-- n:ro_missed -->25<!-- /n --> and recall rises to <!-- n:ro_recall -->99.2%<!-- /n -->, and extra flags rise to <!-- n:ro_extra -->21.5<!-- /n --> per 100 labels. Both numbers are shown in the app; the trade-off is the user's call.

### More evaluations

- **Recall replay.** <!-- n:recall_events -->36<!-- /n --> FDA undeclared-allergen recall events whose reason names a supplier or vendor. A supplier note could be written from <!-- n:recall_notes -->12<!-- /n --> of them, and the pipeline holds all <!-- n:recall_held -->12<!-- /n -->. <!-- n:recall_no_ingredient -->17<!-- /n --> name no ingredient at all, so no note could catch them. Small numbers: the full table is in `eval/results/eval5_recalls.md`.
- **Packet check.** Synthetic set: <!-- n:packet_images -->44<!-- /n --> <!-- n:packet_kind -->synthetic renders of the demo packets<!-- /n -->. Flat packets: the verdict matched the transcription on <!-- n:packet_flat_same -->12 of 12<!-- /n -->. Unsafe verdicts: <!-- n:packet_unsafe -->0<!-- /n -->; when the photo is too poor, the app shows no verdict rather than a wrong one (<!-- n:packet_grey -->9<!-- /n --> images). Real photos: public photos of real ingredient panels from Open Food Facts, each compared with the ingredient text typed for the same product. On a held-out set of <!-- n:photo_ho_n -->49<!-- /n --> photos, chosen after the reader was finished and run once, the app gave a verdict on <!-- n:photo_ho_verdicts -->27<!-- /n --> and no verdict on <!-- n:photo_ho_grey -->22<!-- /n --> (blurred, small or curved in the frame, another language, or only part of the panel read). <!-- n:photo_ho_same -->24 of 27<!-- /n --> verdicts listed exactly the allergens of the typed text. Verdicts with an allergen missing: <!-- n:photo_ho_unsafe -->1<!-- /n -->; on <!-- n:photo_ho_unsafe_ref -->1<!-- /n --> of them the photo was read right and the reference was wrong (checked by eye), so <!-- n:photo_ho_unsafe_ocr -->0<!-- /n --> came from the photo reading. Verdicts with an extra allergen: <!-- n:photo_ho_extra -->2<!-- /n -->. The previous reader (2.2.0) gave <!-- n:photo_ho_prev_verdicts -->21<!-- /n --> verdicts on the same photos and lost a printed allergen on <!-- n:photo_ho_prev_unsafe_ocr -->1<!-- /n -->. On the <!-- n:photo_n -->45<!-- /n --> development photos, verdicts went from <!-- n:photo_dev_before_verdicts -->16<!-- /n --> to <!-- n:photo_verdicts -->30<!-- /n --> and unsafe ones from <!-- n:photo_dev_before_unsafe -->3<!-- /n --> to <!-- n:photo_unsafe -->0<!-- /n -->, numbers tuned on those photos. Every miss: `eval/results/eval8_real_photos.md`.
- **Soak.** <!-- n:soak_notes -->525<!-- /n --> notes sent in a burst through the full pipeline on a development site, with notifications off. Over the notes that were not repeats: median <!-- n:soak_p50 -->10.9<!-- /n --> s from send to hold or pass (p95 <!-- n:soak_p95 -->221.3<!-- /n --> s), <!-- n:soak_errors -->0<!-- /n --> errors, <!-- n:soak_lost -->0<!-- /n --> lost, <!-- n:soak_twice -->0<!-- /n --> notes processed twice, <!-- n:soak_dup_holds -->0<!-- /n --> duplicate holds. The burst exceeds the model's per-minute limit, so busy notes wait and retry; <!-- n:soak_fallback -->5<!-- /n --> were read by the pattern reader. Of the notes that ended held or passed, <!-- n:soak_wrong -->0<!-- /n --> had a different outcome than expected.

Scripts: `eval/score.py`, `eval/swap.py`, `eval/eval3_llm.py`, `eval/eval4_extraction.ts`, `eval/eval5_recalls.ts`, `eval/eval6_packets/`, `eval/eval8_real_photos.mjs`, `eval/soak.py`, `eval/ablation.py`, `eval/eval7_recall_study.ts`. The in-app **Results** page reads the same files.

### Ablation

`eval/ablation.py` switches off one part of the frozen rules at a time and reruns both tests above. Without hidden names, recall falls from <!-- n:mc_recall -->98.0%<!-- /n --> to <!-- n:abl_nohidden_recall -->92.0%<!-- /n --> and the swap test catches <!-- n:abl_nohidden_swap -->84.6% to 87.5%<!-- /n --> of new allergens instead of <!-- n:swap_mc_caught -->93.8% to 95.0%<!-- /n -->. Without exceptions, extra flags rise from <!-- n:mc_extra -->5.3<!-- /n --> to <!-- n:abl_noexc_extra -->10.3<!-- /n --> per 100 labels. Without word boundaries, extra flags rise to <!-- n:abl_nobound_extra -->21.0<!-- /n --> per 100 labels and the swap test reports <!-- n:abl_nobound_swap_other -->94 to 123<!-- /n --> other allergens. The full table is in `eval/results/ablation.md`.

### Why recalls happen

`eval/eval7_recall_study.ts` reads all <!-- n:rs_records -->6,416<!-- /n --> openFDA food recall records whose reason says "undeclared" and keeps the <!-- n:rs_events -->2,160<!-- /n --> recall events about allergens (<!-- n:rs_years -->2008 to 2026<!-- /n -->). Milk is named in <!-- n:rs_milk -->800<!-- /n --> of them (<!-- n:rs_milk_share -->37%<!-- /n -->). Only <!-- n:rs_stated -->287<!-- /n --> events (<!-- n:rs_stated_pct -->13.3%<!-- /n -->) say why it happened. Of those, <!-- n:rs_packaging -->128<!-- /n --> were the wrong package or label, <!-- n:rs_label -->104<!-- /n --> a label that left the allergen out, <!-- n:rs_supplier -->39<!-- /n --> a supplier or supplied ingredient, <!-- n:rs_recipe -->10<!-- /n --> a recipe change and <!-- n:rs_cross -->6<!-- /n --> cross-contact. <!-- n:rs_covered -->281<!-- /n --> name a cause that one of the app's checks looks for (packet check, label check, proof check, supplier change hold); cross-contact is not checked. That is a kind of failure, not a claim the app would have stopped them. The causes come from plain phrase rules; on <!-- n:rs_audit_n -->100<!-- /n --> events read by a person, the rules gave the same cause for <!-- n:rs_audit_agree -->92<!-- /n -->. Most records never say why, which is one reason the app keeps its own audit record. Full tables, every event and its matched words: `eval/results/eval7_recall_study.md` and `.json`.

## Getting started

### Requirements

| Need | Why |
| --- | --- |
| A Jira Cloud site and a Jira admin to install | The app adds a workflow validator, custom fields and admin pages |
| Jira Service Management (the Free plan is enough) | Supplier notes arrive as requests in a service project |
| Jira Assets (optional) | The demo's supply chain as browsable objects; without it the data lives only in Forge SQL |
| Rovo (optional) | The agent and actions |
| A phone browser with a camera (optional) | The packet check; upload and paste work without one |

### Install and first use

You need Jira Cloud with Jira Service Management (its Free plan is enough). Assets and Rovo are optional. A Jira admin does the setup; anyone May Contain asks can answer.

1. **Install** from the [install link](https://developer.atlassian.com/console/install/499bee4f-5bd8-4660-b637-a9b307814232?signature=AYABeBYxA77OCIQ3mVmsmR4C5dcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBCiuu2cuIG2HMpoReO6JPhAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMcpW8WvHJcvLxwtCAIBEIA7%2FUsFZ272hgwAkk%2BUQNyyFsupBtyorPB9MYmd0hyg7cEJfwCyZ36khYhq3n5jTGavb8XDtuG44H4JjZ0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHaUcQs%2FaBN790WxkSSnqsGAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMW3mh5ggA51dA0dyCAgEQgDv2u%2F7R4te0C%2FmtoH4THp7vwLk372Hk5csYO%2BG%2BysKZBJiK4H7ZJBJM3KhD%2BFsqnbgHu0OlsdgPaeotyQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASzT9OE4sETC5EYzz%2FEcw38AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyxBYUSoQLy6BvLHewCARCAO%2BSXtpRx%2BkcCgzwNYHcVC2UFsmlrBmtp%2Brd8uDCcmG%2Bupcf31vMtpJwpj3NunuxNmiJ83l%2BH3q5Qq4G2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAAN8aZm%2BB5Zn6XSheh%2Fhou3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIe8DKTUnv23o9V2xKp26ENqJSjNM%2Fv0y89ffxvqISJmTA%2Bi1uzBtmiR9KHaXvARB%2B9x%2FHeDGAv%2B4TrsqTyks%2FBuuA%3D&product=jira) as a Jira admin, and pick your site.
2. **Open Apps → May Contain** and click **Set up with my own data**. It creates two projects and nothing else: **Supplier changes** (a service project where supplier notes arrive) and **Label print** (print jobs, with **Send to print** blocked while a question is open). You become the default backup owner.
3. **Import your data** on the Import page, in this order: ingredients and supplier statements, products, recipes, current labels, print jobs. Each file has a template and a sample; every row is checked first, and nothing is written while a row has a problem. Columns, examples and every error message: [docs/import-formats.md](docs/import-formats.md). Template files: [docs/import-templates/](docs/import-templates/).
4. **Settings**: choose your market and a backup owner for each product line (search by name), then run the self-test.
5. **Label check**: compare every current label with today's recipe and fix what it finds.
6. **Let suppliers write in**: add the Supplier change request type to a portal group, or connect an email address to the Supplier changes project. To test, paste a note on the Start page.

A note that adds an allergen a printed label does not declare puts that product's open print jobs On hold and asks one named person. A harmless note passes, and the request says why.

Tried the demo first? **Keep the projects, remove the demo data** switches the same projects to your own data. It never deletes anything you imported. **Remove demo** deletes both projects, so it is refused once the site has imported rows or print jobs the demo did not create.

The full guide, with what you should see at each step and what to do when a step is skipped: [docs/install.md](docs/install.md). The same steps on the website: [Get started](https://may-contain.prashantthakur.dev/get-started).

### Try the demo

1. Install the app on a Jira site with Jira Service Management.
2. Open **Apps → May Contain** and click **Build the Hartwell Bakehouse demo** (about a minute). It creates a fictional bakery: a Supplier changes service project, a Label print project with print jobs, and the supplier data. **Remove demo** deletes it (and is refused once you have imported data); answers, pipeline events and the audit record are kept.
3. Under the supplier notes, **Peanut swap** is selected: click **Send this note**. In about 30 seconds two print jobs go **On hold**, with you as the owner of one and as the line's backup owner on the other.
4. Open the held print job and try **Send to print**: Jira blocks it and says who must answer.
5. In the May Contain panel, try to fix the label with "may contain peanuts" only: refused. Accept the proposed Contains line: a linked Label update is created, and the job stays held until it is done.
6. Scan the QR code on the panel with a phone, or **upload a photo** of the sample card from the Start page: PEANUT is shown as not declared.
7. Click **Send a harmless change**: nothing is held, and the reason is posted on the request.

For screenshots, **Settings → Film data** adds 28 more products and nine holds of different ages; they send no notifications, and **Remove demo** deletes them too.

The manual tests, with expected results for every step, are in [docs/testing.md](docs/testing.md).

## Project structure

```
├── manifest.yml                 Forge modules, scopes, functions (no external permissions)
├── src/                         Forge backend (Node 24)
│   ├── index.ts                 Function entry points: resolvers, triggers, consumers, jobs, Rovo actions
│   ├── resolvers/               Every Custom UI resolver (docs/api.md), results and self-test
│   ├── pipeline/                process.ts (stages), verify.ts (quote check), evaluate.ts (match, diff, impact), pdf.ts, complete.ts
│   ├── llm/                     extract.ts (Forge LLM call and pattern reader), schema.ts
│   ├── jira/                    holds.ts (hold, status, comment), access.ts (permission checks), fields.ts, client.ts
│   ├── graph/teamwork.ts        Owner choice from the issue history and Teamwork Graph
│   ├── db/                      Forge SQL schema, migrations and queries
│   ├── registers/               Label check, goods in, line plan, hold drill, statements, recall watch, audit, CSV import
│   ├── rovo/actions.ts          Rovo and MCP actions (reads, plus three the person confirms)
│   ├── demo/                    Demo, film data and own-data setup, demo removal
│   ├── assets/client.ts         Jira Assets client (demo schema and hourly sync)
│   ├── shared/                  Types and pure logic shared with the UI
│   ├── generated/recalls.json   FDA recall snapshot shipped with the release
│   └── answers.ts, jobs.ts, settings.ts, triggers.ts, views.ts, realtime.ts
├── packages/cli/                Command line tool and local MCP server over the rules (npm package)
├── packages/rules/              The allergen rules package (pure TypeScript, own tests, golden test)
│   ├── data/                    Rule tables, one file per allergen with per-market names, plus _markets.yaml and _sources.yaml
│   └── src/                     engine, label parsing, ingredient trees, claims, the frozen-rules port
├── static/ui/                   Custom UI (React): panels, pages, packet check
│   ├── src/surfaces/            One file per screen
│   ├── src/scan/                Camera, OCR and barcode for the packet check
│   ├── e2e/                     Playwright end to end with axe, light and dark
│   └── tests/                   Packet check with a fake camera
├── resource/agent/              Rovo agent prompt
├── skills/allergen-check/       Rovo skill
├── eval/                        Every evaluation script, its data and committed results
├── scripts/                     numbers.mjs, readme-numbers.mjs, collect-results.mjs, recall-snapshot.mjs, deploy-release.mjs, third-party-licenses.mjs
├── site/                        The website (Astro, static, Cloudflare)
├── video/                       The demo film, built from code
├── test/                        Backend unit tests
└── docs/                        Install, import formats, how it decides, rule format, architecture, API, data handling, test plan, accessibility, packet check
```

## Performance

| Measure | Value | How it was measured |
| --- | --- | --- |
| Supplier note to hold or pass, median | <!-- n:soak_p50 -->10.9<!-- /n --> s | Soak of <!-- n:soak_notes -->525<!-- /n --> notes sent in a burst on a development site (`eval/soak.py`), timed over the notes that were not repeats |
| Same, 95th percentile | <!-- n:soak_p95 -->221.3<!-- /n --> s | The burst exceeds the model's per-minute limit, so notes wait and retry |
| Errors, lost notes, duplicate holds | <!-- n:soak_errors -->0<!-- /n -->, <!-- n:soak_lost -->0<!-- /n -->, <!-- n:soak_dup_holds -->0<!-- /n --> | Same soak |
| Notes read by the fallback pattern reader | <!-- n:soak_fallback -->5<!-- /n --> | Same soak; <!-- n:soak_wrong -->0<!-- /n --> of the notes that ended held or passed had the wrong outcome |
| Model time per note, median | <!-- n:e4_p50 -->4.5 s<!-- /n --> | `eval/eval4_extraction.ts`, test split |
| Model cost if it checked labels on its own | <!-- n:llm_cost_1000 -->$0.42<!-- /n --> per 1,000 labels | `eval/eval3_llm.py` |

Jira triggers can take up to 3 minutes to arrive (documented platform behaviour), so the app's own Send button queues the note directly instead of waiting for the event. Notes that come in by email or the portal go through the trigger.

## Privacy and security

- No outside calls: the manifest has no external permissions, and the recall data ships with each release. Production (2.4.0) is eligible for Runs on Atlassian (`forge eligibility -e production`, 17 Dec 2026). Only the development build is not, because of a development-only web trigger the release script leaves out.
- The model runs through Forge LLM on Atlassian. It receives a fixed prompt and the supplier note text only.
- A packet photo leaves the phone only if the user ticks **Save photo (30 days)**; otherwise only the read text is saved, and only when they tap Report.
- Answers, pipeline events and the audit record are insert-only. A test scans the backend code and fails the build on any `UPDATE`, `DELETE` or `TRUNCATE` against those tables.
- Building or removing the demo, importing data and saving settings need a Jira admin. Answering a hold needs its owner, its backup (set when the hold escalates) or a Jira admin, whose answer is recorded as an override. Holds and panels show only what the person can see in Jira; recipes, labels and supplier statements need access to the Label print project.
- Every table, field, scope and retention period is listed in [docs/data-handling.md](docs/data-handling.md). Report a security problem as described in [SECURITY.md](SECURITY.md).

## Limits

- It checks allergen declarations only. The line plan counts cleans from the recipes on file; it knows nothing about dust, rework, shared tools or whether a clean was done. The app does not judge a whole label against a market's law, or verify what a supplier says.
- It is only as good as the recipes and statements on file. "Not in recipe" is not a free-from claim.
- The frozen rules miss some declared allergens on real labels (<!-- n:mc_missed -->59<!-- /n --> of <!-- n:test_declared -->2,956<!-- /n -->), many of them refined soybean or peanut oil, which US law exempts. Counts by allergen are in `eval/results_test.json`; per-label predictions are in `eval/preds_py.json`.
- The tables the app runs still miss <!-- n:v2_missed -->28<!-- /n --> of the same <!-- n:test_declared -->2,956<!-- /n -->. They have been scored on that half once; a later change to them is not a new held-out result.
- The app refuses a step in Jira. It cannot stop a printer: if artwork goes out without moving the print job, the app does not see it.
- EU and UK: the rule tables carry the 14 allergens and the emphasis declaration style. The label fix is the ingredient list with each allergen marked **like this**; the app checks the marks in the text it stores, but it cannot see bold type on printed artwork, so the label check asks you to check the artwork.
- The owner choice can end with nobody when no rule finds a person, no backup owner is set and the admin who set up the app is not an active person; the hold is still created, any Jira admin can answer it, and it asks for a backup in Settings.
- The packet check reads English text. Curved, glossy or very small print can fail the confidence gate.
- Recall watch covers US FDA recalls in the snapshot shipped with each release (a 90-day window), not live recalls.
- Model calls go through Forge LLM, which has no free allowance and is billed to whoever deploys the app.

## Roadmap

Done:

- Supplier change pipeline with quoted fields, rules, holds, the Send to print guard and a named owner
- Answer panel with Change the label, Reject and Not affected, and linked Label updates
- Label check, proof check, allergen matrix, customer questionnaire, supplier statements and what-if
- Recall watch and the Rovo recall check
- Goods-in check, line plan and hold drill
- Phone packet check with upload and paste fallbacks
- Setup for your own data, CSV import, audit record, Rovo agent, skill and MCP tools
- Five markets, evaluations, ablation and the recall study
- EU and UK label fixes in the ingredient list, with each allergen emphasised
- Word and Excel specifications, and notes that wait for a person when part could not be read

Next:

- Field testing of the packet check on more phones and real packets
- More label languages for the packet check
- Supplier portal replies that update the statement on file directly
- Listing on the Atlassian Marketplace

## Troubleshooting

| Problem | What to do |
| --- | --- |
| No print job went on hold after a supplier note | Open the request: the change panel shows each stage. If it says no known ingredient matched, fix the item code or ingredient in the change panel, or add the ingredient in Import. If it passed, the reason says whether the change added nothing the label lacks or no print job is scheduled for the affected products |
| The request says May Contain could not read part of the note | Paste the missing text in the change panel, or click **I checked it by hand** and say what you checked. Until then the change does not pass |
| A print job says "Not checked yet: which product does this job print?" | It was made by hand, so May Contain does not know its product. Choose it in the panel, or put the product name or GTIN in the summary next time; the job is then checked against every open change |
| The hold took minutes, not seconds | Jira trigger events can take up to 3 minutes. Notes sent with the app's own Send button start at once. When the model is busy, the note also waits and retries |
| "Model busy … trying again" on a change | The note waits and retries. If the model stays busy, the pattern reader fills what it can and the panel marks the reading "(fallback)". Check the fields, then use Fix or Confirm extraction |
| Send to print is not blocked | The validator must be on the transition in your print workflow. The app's setup adds it to the Label print project; if that step was skipped, the panel says "Holds are advisory on this project" |
| A non-admin sees "Ask a Jira admin" on the Start page | Building the demo or setting up the projects needs a Jira admin. Importing and saving settings do too |
| The camera does not open on the phone | Use **Upload a photo** or **Paste text**: both run the same check |
| The packet check shows no verdict | The photo was below the confidence gate. Hold the packet flat, fill the guide box, avoid glare, or paste the text |
| Import refuses the file | Nothing is written while any row has a problem. The page lists the row, column and problem for each; [docs/import-formats.md](docs/import-formats.md) explains every message |
| Remove demo left something behind | The Start page lists anything that could not be deleted |

More help: [Support](https://may-contain.prashantthakur.dev/support), or open a [GitHub issue](https://github.com/Prashant-thakur77/may-contain/issues).

## FAQ

**Does the AI decide whether a product contains an allergen?** No. The model only copies words out of the supplier's note. Every allergen decision comes from the rules package, which lists its source for each rule ([docs/how-it-decides.md](docs/how-it-decides.md)).

**We do not track print jobs in Jira yet. Can we use it?** Yes. The setup gives you a Label print project with the workflow ready; create one Print job per run, or import them from CSV. Without print jobs, Label check, the matrix, proof check and supplier statements still work from your recipes and labels, and a supplier note still says which labels need to change.

**What happens to a harmless change, like a sugar swap?** Nothing is held. The request gets a comment saying why it passed.

**Can someone release a hold without answering?** Not through Send to print, as long as the validator is on the print workflow's transition. Only the owner, the backup or a Jira admin can answer; an admin's answer is recorded as an override, and every answer is recorded.

**Does it work for the EU or UK?** Yes, for allergen declarations. The rules and the label check cover the 14 EU/UK allergens, and the label fix is the ingredient list with each allergen emphasised. The app cannot see bold type on printed artwork (see [Limits](#limits)).

**What does it cost?** The code is open source (MIT). Model calls go through Forge LLM, which is billed to whoever deploys the app.

## Development

```sh
npm install
npm test                                  # backend, rules and UI unit tests
npm run test:e2e -w @may-contain/ui       # Playwright with axe, light and dark (mock backend)
npm run test:scan -w @may-contain/ui      # packet check with a fake camera
npm run golden -w @may-contain/rules      # TypeScript port of the frozen rules vs the Python rules (not the app's tables)
npm run eval:v2 -w @may-contain/rules     # the app's rule tables on the development half of the labels
npm run build:ui && npx forge deploy      # build the Custom UI, then deploy to development
npm run deploy:release -- staging         # refresh the recall snapshot, then deploy staging or production without the development trigger
python3 eval/demo_path.py --account <id>  # the two-minute path on your development site (add --build to rebuild the demo)
python3 eval/live_gate.py                 # the print gate, late jobs and Word/Excel notes on your development site
MC_DPR=2 npm run test:e2e -w @may-contain/ui && node site/scripts/screens.mjs   # refresh the screenshots
node scripts/collect-results.mjs          # Results page data from eval/results
node scripts/readme-numbers.mjs           # README numbers from the results files (--check to verify)
```

Requires Node 24 and the Forge CLI (`npx forge`). More: [test plan](docs/testing.md), [rule table format](docs/rules-format.md), [resolver contract](docs/api.md), [architecture](docs/architecture.md), [skill for outside agents](docs/skill.md), [spikes](docs/spikes.md).

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). The most useful help: real packet photos for the packet check evaluation, rule rows for markets and hidden names we miss (each with its source, see [docs/rules-format.md](docs/rules-format.md)), and testing by people who manage food labels. Security problems: [SECURITY.md](SECURITY.md).

## Licence

MIT, see [LICENSE](LICENSE). The licences of the packages and data the app and the website ship, and the reuse terms of the rule and recall sources, are in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
