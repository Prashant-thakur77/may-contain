# Submission text

Text for the Devpost form. Every number sits between number markers (see the README) and is written by
`node scripts/readme-numbers.mjs` from the committed results files, the same as the README. CI fails if a number
here is out of date. `node scripts/submission-paste.mjs` writes `docs/submission/DEVPOST.md`, the same text with
the markers removed and the pictures linked, ready to paste. The pictures are frames of the film, in
`docs/submission/`.

## Project name

May Contain

## Elevator pitch

Holds the label print job in Jira when a supplier change adds an allergen, and asks the one person who must answer.

## The one-sentence demo

A supplier emails that soy nuts are now peanuts. Within seconds the cookie's label print job is on hold in Jira
with one named owner, and a phone held over the packet draws PEANUT where the label says nothing.

## Inspiration

In July 2023 a cookie supplier switched a soy-nut ingredient to peanuts. The supplier's lawyer says 11 staff at
the retailer got the email; the retailer says its safety lead was never told. The label never changed, and a
customer with a peanut allergy died. Fault is disputed
([NBC New York](https://www.nbcnewyork.com/news/national-international/cookie-company-says-it-alerted-stew-leonards-about-recipe-change-before-customers-death/5071186/?amp=1)).

Eleven people were told. Nobody was asked.

It is not rare. FDA staff who studied allergen recalls ranked "failure to carry forward allergen
information from an ingredient to the final product label" as the third most common cause ([Food Safety Magazine](https://food-safety.com/articles/4312-learning-from-fda-food-allergen-recalls-and-reportable-foods)).
We read the records ourselves: all <!-- n:rs_records -->6,416<!-- /n --> FDA food recall records whose reason
says "undeclared". They make <!-- n:rs_events -->2,160<!-- /n --> allergen recall events. Only
<!-- n:rs_stated -->287<!-- /n --> say why it happened, and <!-- n:rs_covered -->281<!-- /n --> of those name a
failure one of the app's checks looks for: the wrong packet, an allergen left off the label, a supplier change.

![Every FDA undeclared-allergen recall, sorted by the cause the record states](submission/08-fda-recall-study.jpg)

Recall tools start after the food ships. We wanted something that starts before the label prints, in the place
where supplier requests and print jobs already live: Jira.

## What it does

A supplier change arrives in Jira Service Management as typed text, a pasted email, or a PDF, Word or Excel
file. The model copies out what changed, and every field must quote the note word for word; code drops any field
whose quote is not there.

![The supplier's note arrives in Jira Service Management, and May Contain quotes the words that matter](submission/01-supplier-note.jpg)

A rule table with a source for every row then compares the recipe before and after with the printed Contains
line. If an allergen is new and undeclared, every affected print job goes On hold. One owner is picked (label
owner, last approver, a recent contributor found through Teamwork Graph, then the line's backup), and that person
gets one question with the evidence attached.

![Both print jobs on hold, each with the quote, the rule and one named owner](submission/02-labels-on-hold.jpg)

Jira refuses Send to print until the owner answers. Anything the app could not read is listed, and the change
waits for a person instead of passing.

![Send to print is blocked by a workflow validator that names who must answer](submission/03-send-to-print-blocked.jpg)

The answer panel offers three answers. Change the label comes with the new Contains line already written by the
rules. A label that only adds "may contain peanuts" is refused when the recipe contains peanut, because "may
contain" is for cross-contact and an ingredient must be declared. Reject the ingredient replies to the supplier.
Not affected needs a reason, which is kept.

![A "may contain" line is refused when peanut is in the recipe, with the reason and its source](submission/04-may-contain-refused.jpg)

Once the label update is done, the hold lifts and the job can print.

![Answered, label v4 attached, no open questions: the job is Ready](submission/05-answered-and-ready.jpg)

An email is only one place to catch a change. The same rules check at four points:

1. The email: a supplier's note is read when it arrives.
2. The loading dock: the goods-in check compares the bag in someone's hands with the statement on file. If it
   lists an allergen nobody announced, the bag's own words open the supplier change and the print jobs are held.
3. The line: the line plan finds the run order with the fewest full allergen cleans, and when a change brings an
   allergen a line has never had, it names the neighbouring products whose own recipes did not change.
4. The packet: a phone reads the printed panel in the browser and draws what is missing.

![A phone reads the barcode and the printed panel and marks PEANUT as not declared](submission/07-phone-packet-check.jpg)

And it can be practised. A hold drill sends a made-up change to the person a real one would reach, times the
answer, and shows which affected labels they missed.

Around that core:

- Labels on hold lists every held job live, with filters by line, supplier and allergen.
- Label check runs every current label against today's recipe: the Contains line, the "may contain" line and any
  free-from claim, red, amber or green, each finding with the matched words, the ingredient and the rule. The
  precautionary label register records why each "may contain" line is there.
- Proof check compares a printer's proof (a PDF with a text layer, or pasted text) with the approved label and
  today's recipe before sign-off.
- The allergen matrix shows products and raw materials by allergen, each cell with its reason, and exports a
  customer questionnaire per product.
- Supplier statements tracks when each statement is due, opens a reconfirmation request on the supplier desk and
  checks the reply like any other note. A what-if preview shows which labels a supplier switch would change.
- Recall watch lists the FDA undeclared-allergen recalls that name one of your suppliers or the same kind of
  ingredient you buy, and offers a reconfirmation request with the recall named in it. The recalls ship with
  each release, so the app makes no outside calls.
- The audit record lists each change and decision for a date range, with the quotes, the rule, who answered, when
  and why, as CSV or a printable page.
- Import brings in ingredients, products, recipes and labels from CSV, checking every row before anything is
  written.
- Settings cover the market (US, EU, UK, Canada, Australia and New Zealand), the refined-oil policy, backup
  owners, escalation and custom synonyms. Results shows every evaluation inside the app.
- A Rovo agent, skill and MCP tools answer what is on hold and why, who must answer, and which products use an
  ingredient. Paste a supplier's email into Rovo chat and the agent files it as a change. Rovo asks the person to
  confirm each action, and no action can answer or release a hold.
- A command line tool and a local MCP server (`npx may-contain`) run the same rule table on a laptop, with no
  Jira.

It covers allergen declarations. It is not a recall tool, and it does not check a whole label against a market's
labelling law. The line plan works from recipes: it does not check that a clean was done.

## How we built it

Forge modules: Jira issue panels, an issue glance, a global page, admin pages, a workflow validator, custom
fields, an entity property, product triggers, queues, scheduled jobs, Forge SQL, KVS, Object Store, Realtime,
Forge LLM, a Rovo agent with actions and a skill, and MCP. Nothing leaves Atlassian's cloud: the manifest has no
outside egress, and the packet check's text and barcode readers ship as app resources.

![Every step runs on Atlassian, and nothing is sent outside it](submission/13-runs-on-atlassian.jpg)

The model and the rules have separate jobs. The model reads the note into fields with quotes, and its schema has
no allergen field. `packages/rules` is plain TypeScript with no Forge imports, so the same code runs in the
functions, in the browser and in the evaluations. It also holds an exact port of the frozen evaluation rules,
which a golden test checks on 2,645 labels.

![The model copies quoted fields; the rules package makes every allergen decision](submission/06-model-copies-rules-decide.jpg)

The pipeline is a queue consumer with eight stages, each logged on the change's timeline. When the model is busy,
a note waits 30, 60 and then 120 seconds before a pattern reader takes over, and its output goes through the same
quote check. Holds are unique per change, job and allergen, so a retry never holds twice. Answers and events are
insert-only.

![One change through the pipeline: Teamwork Graph picks the owner when the label has none](submission/12-teamwork-graph-in-the-pipeline.jpg)

A bag checked at the dock skips the model: its fields are copied from the bag by code, then go through the same
stages. The line plan is a small piece of graph theory. Products can follow each other without a clean when each
one's allergens are contained in the next one's, so the fewest cleans is a minimum chain cover, found by maximum
matching. A test compares it with every possible order on 400 random days. The drill uses the same function as a
real hold to pick who is asked.

## Proof

The rules were tuned on half of a public set of real US labels, frozen (sha1 <!-- n:rules_sha1 -->2dd05ac3<!-- /n -->)
and run once on the other <!-- n:test_labels -->1,322<!-- /n -->.

| | Keyword list | Frozen rules |
| --- | --- | --- |
| Declared allergens found (of <!-- n:test_declared -->2,956<!-- /n -->) | <!-- n:kw_recall -->93.5%<!-- /n --> | <!-- n:mc_recall -->98.0%<!-- /n --> |
| Allergens the keyword list misses, like casein or semolina (of <!-- n:hard_declared -->191<!-- /n -->) | <!-- n:kw_hard_found -->0<!-- /n -->, by definition | <!-- n:mc_hard_found -->176<!-- /n --> |
| New allergen caught in the supplier swap test | <!-- n:swap_kw_caught -->76.6% to 81.0%<!-- /n --> | <!-- n:swap_mc_caught -->93.8% to 95.0%<!-- /n --> |

![Allergens hidden behind other names: a keyword list finds none, the rules find most](submission/09-hidden-allergens-vs-keywords.jpg)

The app runs a later version of those tables, improved on the tuning half and then run on the test half once:
<!-- n:v2_recall -->99.1%<!-- /n --> of declared allergens, <!-- n:v2_extra -->2.9<!-- /n --> extra flags per 100 labels.

Why not just ask a model? A model alone found <!-- n:llm_recall -->99.4%<!-- /n --> of declared allergens, more
than the rules, but gave a different answer on <!-- n:llm_disagree_labels -->30<!-- /n --> labels across three
identical runs and cites no source. In the supplier swap test the rules caught more new allergens than the model
did. So the model reads and the rules decide.

![The same labels through a model: about as many found, a different answer on some runs, no source](submission/10-why-not-just-a-model.jpg)

![New allergens caught in a thousand supplier swaps, three runs: keyword list, model alone, rules](submission/11-supplier-swap-test.jpg)

On <!-- n:e4_test -->80<!-- /n --> held-out supplier notes the app made the right hold decision on
<!-- n:e4_app_correct -->80<!-- /n -->, with <!-- n:e4_halluc -->0<!-- /n --> invented fields reaching the panel and
<!-- n:e4_harmless_held -->0<!-- /n --> of <!-- n:e4_harmless_n -->20<!-- /n --> harmless notes held. A burst of
<!-- n:soak_notes -->525<!-- /n --> notes through the live app ended with <!-- n:soak_wrong -->0<!-- /n --> wrong
outcomes, <!-- n:soak_lost -->0<!-- /n --> lost and <!-- n:soak_dup_holds -->0<!-- /n --> duplicate holds.

The result against us: the frozen rules miss <!-- n:mc_missed -->59<!-- /n --> declared allergens on the test
labels, <!-- n:mc_missed_soy -->33<!-- /n --> of them soy from refined soybean oil, which US law exempts. Turning
on Declare refined oils raises recall to <!-- n:ro_recall -->99.2%<!-- /n --> and extra flags to
<!-- n:ro_extra -->21.5<!-- /n --> per 100 labels. The app shows both and leaves the choice to the user.

The packet check was run on public photos of real ingredient panels and compared with the ingredient text typed
for each product. On a held-out set of <!-- n:photo_ho_n -->49<!-- /n --> photos, chosen after the reader was
finished and run once, it gave a verdict on <!-- n:photo_ho_verdicts -->27<!-- /n --> and refused
<!-- n:photo_ho_grey -->22<!-- /n --> as too poor or too partial to read; <!-- n:photo_ho_same -->24 of 27<!-- /n -->
verdicts listed exactly the typed allergens. <!-- n:photo_ho_unsafe -->1<!-- /n --> verdict missed an allergen of
the typed text; checked by eye, <!-- n:photo_ho_unsafe_ocr -->0<!-- /n --> came from the photo reading.

A person reading <!-- n:rs_audit_n -->100<!-- /n --> of the recall events agreed with the cause rules on
<!-- n:rs_audit_agree -->92<!-- /n -->. An ablation switches off one part of the rules at a time: without hidden
names the swap test catches <!-- n:abl_nohidden_swap -->84.6% to 87.5%<!-- /n --> instead of
<!-- n:swap_mc_caught -->93.8% to 95.0%<!-- /n -->.

Every number here is written by the evaluation scripts from the committed results files. The misses are
published with the results.

## Challenges we ran into

The print guard is a Forge expression validator: it can block Send to print and return a message, and nothing
more, so the message names who must answer and the panel does the rest. The camera inside the Jira iframe needed
its own worker and asset loading, since nothing may come from a CDN. The refined-oil exemption is a real policy
choice with no right answer, so it became a setting with both numbers shown. A deleted Jira project keeps its key
in the trash, which broke the demo builder on reused sites until it learned to check for that. On a brand-new
site the service desk may refuse a new request type, so supplier notes fall back to the project's existing type.

## Accomplishments that we're proud of

- A print job that waits for a person: Jira itself refuses Send to print until the label owner answers.
- <!-- n:mc_hard_found -->176<!-- /n --> of <!-- n:hard_declared -->191<!-- /n --> allergens hidden behind other
  names found on <!-- n:test_labels -->1,322<!-- /n --> labels the rules never saw, where a keyword list finds
  none.
- <!-- n:e4_halluc -->0<!-- /n --> invented fields across <!-- n:e4_test -->80<!-- /n --> held-out supplier notes,
  because every field must quote the note.
- A clean install on a brand-new Jira site, from the install link to a held print job and its release, with no
  setup questions.
- Every step runs on Atlassian. The manifest declares no outside fetch.

## What we learned

Keeping the model to one narrow job made everything else testable. Once every field had to quote the note, the
evaluation could count invented fields, and the answer was zero.

## What's next

Linking the label update to the artwork file, and measuring the packet check's camera flow on real phones. A
scheduled reminder for overdue supplier statements, checking supplier replies as they arrive instead of on a
button, and writing imported data to Assets.

## The website

[may-contain.prashantthakur.dev](https://may-contain.prashantthakur.dev) has a two-minute tour, the install
guide, every number with its method and misses, the recall study, and eight free tools that run the same rule
table in the browser: a label checker, an ingredient checker, a supplier statement compare, an "ask the
supplier" message builder, an allergen matrix, a declaration builder for five markets, a "may contain"
action-level calculator and the rule table itself.

![The public website: tour, install guide, results, recall study and developer tools](submission/15-website.jpg)

## Built with

forge, jira, jira-service-management, assets, teamwork-graph, rovo, mcp, forge-sql, forge-llm, typescript,
react, tesseract.js, zxing, astro

## Try it out links

- Install on Jira Cloud: https://developer.atlassian.com/console/install/499bee4f-5bd8-4660-b637-a9b307814232?signature=AYABeBYxA77OCIQ3mVmsmR4C5dcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBCiuu2cuIG2HMpoReO6JPhAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMcpW8WvHJcvLxwtCAIBEIA7%2FUsFZ272hgwAkk%2BUQNyyFsupBtyorPB9MYmd0hyg7cEJfwCyZ36khYhq3n5jTGavb8XDtuG44H4JjZ0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHaUcQs%2FaBN790WxkSSnqsGAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMW3mh5ggA51dA0dyCAgEQgDv2u%2F7R4te0C%2FmtoH4THp7vwLk372Hk5csYO%2BG%2BysKZBJiK4H7ZJBJM3KhD%2BFsqnbgHu0OlsdgPaeotyQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASzT9OE4sETC5EYzz%2FEcw38AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyxBYUSoQLy6BvLHewCARCAO%2BSXtpRx%2BkcCgzwNYHcVC2UFsmlrBmtp%2Brd8uDCcmG%2Bupcf31vMtpJwpj3NunuxNmiJ83l%2BH3q5Qq4G2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAAN8aZm%2BB5Zn6XSheh%2Fhou3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIe8DKTUnv23o9V2xKp26ENqJSjNM%2Fv0y89ffxvqISJmTA%2Bi1uzBtmiR9KHaXvARB%2B9x%2FHeDGAv%2B4TrsqTyks%2FBuuA%3D&product=jira
- Website: https://may-contain.prashantthakur.dev
- Code: https://github.com/Prashant-thakur77/may-contain

## Video

[YouTube link, added after upload]

## Image gallery

Upload these from `docs/submission/`, in this order, with these captions:

| File | Caption |
| --- | --- |
| 00-cover.jpg | May Contain for Jira |
| 02-labels-on-hold.jpg | A supplier change adds peanut: both print jobs go on hold, each with one named owner |
| 03-send-to-print-blocked.jpg | Jira refuses Send to print until the owner answers |
| 04-may-contain-refused.jpg | "May contain peanuts" is refused when peanut is in the recipe |
| 05-answered-and-ready.jpg | The owner changes the label; the hold lifts |
| 07-phone-packet-check.jpg | A phone over the printed packet marks PEANUT as not declared |
| 01-supplier-note.jpg | The supplier's note arrives in Jira Service Management |
| 06-model-copies-rules-decide.jpg | The model copies quoted fields; the rules decide |
| 09-hidden-allergens-vs-keywords.jpg | <!-- n:test_labels -->1,322<!-- /n --> held-out labels: hidden allergen names a keyword list misses |
| 10-why-not-just-a-model.jpg | Why not just ask a model? |
| 11-supplier-swap-test.jpg | New allergens caught in supplier swaps |
| 08-fda-recall-study.jpg | Every FDA undeclared-allergen recall, by stated cause |
| 12-teamwork-graph-in-the-pipeline.jpg | One change through the pipeline; Teamwork Graph finds the owner |
| 13-runs-on-atlassian.jpg | Runs on Atlassian: nothing is sent outside |
| 14-what-makes-it-different.jpg | What makes it different |
| 15-website.jpg | The public website |

## Testing instructions

1. Open the [install link](https://developer.atlassian.com/console/install/499bee4f-5bd8-4660-b637-a9b307814232?signature=AYABeBYxA77OCIQ3mVmsmR4C5dcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBCiuu2cuIG2HMpoReO6JPhAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMcpW8WvHJcvLxwtCAIBEIA7%2FUsFZ272hgwAkk%2BUQNyyFsupBtyorPB9MYmd0hyg7cEJfwCyZ36khYhq3n5jTGavb8XDtuG44H4JjZ0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHaUcQs%2FaBN790WxkSSnqsGAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMW3mh5ggA51dA0dyCAgEQgDv2u%2F7R4te0C%2FmtoH4THp7vwLk372Hk5csYO%2BG%2BysKZBJiK4H7ZJBJM3KhD%2BFsqnbgHu0OlsdgPaeotyQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASzT9OE4sETC5EYzz%2FEcw38AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyxBYUSoQLy6BvLHewCARCAO%2BSXtpRx%2BkcCgzwNYHcVC2UFsmlrBmtp%2Brd8uDCcmG%2Bupcf31vMtpJwpj3NunuxNmiJ83l%2BH3q5Qq4G2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAAN8aZm%2BB5Zn6XSheh%2Fhou3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIe8DKTUnv23o9V2xKp26ENqJSjNM%2Fv0y89ffxvqISJmTA%2Bi1uzBtmiR9KHaXvARB%2B9x%2FHeDGAv%2B4TrsqTyks%2FBuuA%3D&product=jira) and pick your Jira site (Jira Service Management is needed). Approve the scopes.
2. Open Apps → May Contain. Expected: the self-test lines are green.
3. Click Build the Hartwell Bakehouse demo. Expected after about a minute: "Ready", with links to the two new
   projects.
4. Click Send a supplier change → Peanut swap. Expected within about 30 seconds: Labels on hold shows Harvest
   Crunch Cookies and Honey Oat Bars on hold, with you as the owner.
5. Open the first held print job and try Send to print. Expected: blocked, naming who must answer.
6. In the May Contain panel, choose Change the label and try "may contain peanuts" only. Expected: refused,
   with the reason. Then accept the proposed Contains line. Expected: a linked Label update, and the job stays
   held until it is done. Complete it. Expected: the job is released.
7. No phone? Use the upload button. Scan the QR code on the panel with a phone, or upload the sample card from
   the welcome page. Expected: PEANUT shown as not declared.
8. Send Harmless change. Expected: nothing held, and a comment giving the reason.
9. Write your own note. Create a request in the Supplier changes desk and paste any of these, or your own words:
   "From March our Seasoning 44 (item OST-644) will include whey powder for a creamier taste." (holds Sea Salt
   Crackers for milk), "Vanilla extract is being replaced by natural flavouring in item OST-610." (holds: the
   owner is told to get a breakdown from the supplier), "Our cane sugar now comes from the second mill; nothing
   else changes." (passes, with the reason).
10. Optional: open Label check and click Check all labels again. Expected: Cocoa Crunch Bars and Ginger Snaps red
    (a gluten-free claim with barley malt in the recipe; egg only in the "may contain" line), with the rule for
    each. Open Allergen matrix and click any cell to see why.
11. Optional: open Goods in, click Use a sample bag, then Compare with the statement on file. Expected: an
    allergen nobody announced, and a button that opens the change and holds the print job. Open Line plan for the
    neighbours it reaches.
12. Optional: on Labels on hold, follow Practise with a hold drill and start the suggested one. Expected: a work
    item marked DRILL assigned to you, and your time and missed labels after you answer.
13. Optional: in Rovo chat, pick the May Contain agent and ask "What's on hold and why?" or "What run order needs
    the fewest cleans on Cookies?" Then paste a supplier's note and say "File this as a change". Expected: Rovo
    asks you to confirm, then names the new request; a minute later the affected print jobs are held.
14. Remove demo deletes the two projects and the demo's data. Answers and the audit record are kept. It is
    refused once the site holds imported data; if you removed the demo and imported nothing, the Start page offers
    it again.

## Bonus prizes

Teamwork Graph. When a held label has no owner, the app does not pick a name at random. It asks Teamwork Graph,
as a person on the site because the graph is permission-filtered, who commented on the related work items in the
last 90 days, who is still active, and who shares a team with them. The chosen owner is shown with the reason,
for example "Recent contributor: commented 2 days ago, on the line owner's team". The graph does a visible job:
it decides who is asked.

Rovo agents. The May Contain agent answers what is on hold and why, who must answer, which products use an
ingredient, whether an ingredient list contains an allergen, and which run order needs the fewest cleans. It also
acts: it files a supplier's email as a change, checks a delivered bag against the statement on file, and starts a
hold drill. Each of these is a CREATE action, so Rovo shows it and runs it only after the person confirms, with
their own access. The agent can never answer or release a hold; only the label's owner can, in the answer panel.

Atlassian MCP. The read tools are exposed over MCP, with a skill file describing how an outside agent should use
them. The writes stay inside Rovo, where a person confirms them. For agents outside Jira, the npm package starts a
local MCP server with seven read-only tools on the same rule table.
