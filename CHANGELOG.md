# Changelog

Versions are the app's Forge production versions. Dates are UTC.

## 2.9.0 (production), 21 Dec 2026

**Try the demo after removing it**
- "Keep the projects, remove the demo data" switched a site to its own data, and the demo could not be built there
  again. While nothing has been imported, the Start page now offers "Build the Hartwell Bakehouse demo" in the same
  two projects. A site holding imported ingredients, products, labels or print jobs is still refused.

## 2.8.0 (production), 21 Dec 2026

**Fixes found by a clean install on a new site**
- On a brand-new site the app is not an agent of the Supplier changes project it creates, so Jira refused it the
  project's request types and every in-app note failed with "There is no Supplier changes project yet". Service desk
  calls that Jira refuses the app are now made again as the person who clicked; that person leads the project.
- When Jira refuses a new "Supplier change" request type, notes are filed under the project's own "Emailed request"
  type, which "Remove demo" never deletes. A site whose build skipped the step is repaired on the first note sent.
- A reply to the supplier that Jira refuses is logged and no longer stops the answer.

## 2.6.0 (production), 20 Dec 2026

**Rovo agent and MCP**
- Two new read-only actions, also MCP tools: "Are any of our labels wrong today?" runs the label check and gives the
  red and amber labels first, each with the words, the rule and its source, and the Contains line today's recipe
  needs. "Which supplier statements are due?" lists statements by review date, overdue first.

**Command line**
- `may-contain matrix products.csv` gives product × allergen for a whole range, with what to ask the supplier about
  vague parts; `--csv` writes a spreadsheet. The local MCP server has the same as `allergen_matrix`.

## 2.5.0 (production), 20 Dec 2026

**Rovo agent**
- The agent can now act, and Rovo asks the person to confirm each step first: file a supplier's email as a change,
  word for word; check a delivered bag against the statement on file, and open a change when it adds an allergen;
  start a hold drill for an ingredient and an allergen.
- Each runs as the person in chat and needs the same access as the button in the app. None can answer, release or
  change a hold, and the MCP tools stay read-only.
- New conversation starter: "File this supplier email as a change".

**Command line and local MCP server**
- `packages/cli`, an npm package named `may-contain`: check an ingredient list, compare a supplier's old and new
  list against the printed Contains line (hold, ask the supplier or pass), check a label against a recipe, propose a
  Contains line, and plan a line's run order from a CSV. Exit code 2 means there is something to act on.
- `may-contain mcp` starts a local MCP server with read-only tools on the same rule table, for any MCP client.
  It reads only the texts it is given and makes no network calls.
- The run-order search moved into the rules package, so the app and the command line give the same plan.

## 2.4.0 (production), 17 Dec 2026

**Goods in**
- Photograph a delivered bag, or type its label, and the app compares it with the supplier statement on file. An
  allergen nobody announced opens a supplier change with the bag's own words, and the print jobs that use the
  ingredient are held.
- The same bag twice leads to one request. The photo is read in the browser and is not stored.

**Line plan**
- For each shared line: the run order that needs the fewest full allergen cleans, with what is left on the line at
  each one. Move products to see what another order costs, record the plan, print the run sheet.
- When a change brings an allergen a line has never had, the page names the neighbouring products to review.
- Rovo and MCP can answer the same question with a read-only action.

**Hold drill**
- Send a made-up change to the person a real one would reach, marked as practice, and see how long the answer takes
  and which affected labels were missed. Nothing is held.
- A list of who a change would reach for every label today, with the weak spots first.

**Holds**
- When a note lists a breakdown, the hold quotes the part that carries the allergen instead of the first part.

## 2.3.0 (production), 17 Dec 2026

**Packet check**
- When a photo cannot be read as it is, the page finds the ingredient panel in it, straightens it and reads it on its
  own. This helps with small panels, dark packs, columns, tilted and sideways photos. The same confidence check
  applies to every read.
- No verdict on part of a list: when ingredients that name another allergen stand just outside the part that was read,
  the page says so instead of showing a result.
- "Ingredients" inside another phrase ("modified milk ingredients") no longer starts the list.

**Rules**
- Ingredients after "may contain one or more of" are read as part of the list, not as a precautionary statement.
- A closing "peanut free" or "baked in a nut free facility" sentence is not read as an ingredient.

**Whole labels**
- A label import takes the Contains line and the "may contain" sentence out of `printed_ingredients` when an export
  keeps the whole panel in one column, and refuses a row whose two Contains lines disagree.
- The Rovo and MCP ingredient check reads a whole pasted panel: it names the allergens the Contains line leaves out and
  keeps "may contain" wording apart from the ingredients.

**Start page**
- The expected result of a sample note is hidden once a note has been sent.

## 2.2.0 (production), 15 Dec 2026

**Nothing passes unread**
- Word and Excel specifications are read as well as text and PDF. Anything that could not be read (a scan, a photo, a
  file over the limit) is listed on the request, and the change waits until a person pastes the text or records what
  they checked. Labels on hold lists these unfinished changes.
- A change that is already in the recipe on file is still compared with every printed label, in the pipeline and in
  the what-if preview.
- Once a Label update is open, one answer settles every open change it covers on that print job.

**The print gate**
- A print job made by hand, or after the change came in, is asked the product's open questions. A job whose product is
  unknown asks for it first, and cannot be sent to print until it has been checked.
- A hold property changed outside the app is put back every few minutes.
- Deleting a print job or a Label update in Jira settles or re-opens its questions.

**Fewer surprises**
- The same note sent twice points to the first request instead of looking like an empty one.
- Setup continues after a temporary Jira error, and can be run again after a failure without leftovers getting in the
  way.
- Single imported ingredients and products can be removed from the Import page when nothing uses them.

**Access**
- Recipes, labels, the matrix, supplier statements and recall matches are shown only to people who can see the Label
  print project, on the pages and in Rovo.

**Rules**
- More names and spellings, species named where a market asks for them, and only real declarations read from a label.
  The tables were scored on the held-out half of the labels once; the Results page shows them beside the frozen rules.

## 2.1.0 (production), 15 Dec 2026

- Rovo and MCP action **Check a recall notice**: match a pasted recall notice, or the FDA allergen recalls shipped
  with the release, to your suppliers and ingredients. Read-only.
- EU and UK label fixes: the fix is now the new ingredient list with each allergen marked **like this**, shown and
  editable in the answer panel with a preview. It is accepted when every allergen the change adds is emphasised
  everywhere it appears in the list; "may contain" alone is still refused. US, Canada and Australia/New Zealand keep
  the Contains line.
- Label fix checks, the label check, the proof check and the Rovo label check now use the site's custom synonyms.
- A product with open print jobs but no current label on file is no longer passed silently: the change panel and the
  request say "<product> has no current label on file: import or set its label to check it", with a Retry button.
- When no rule finds an owner, the hold is still created and goes to the Jira admin who set up May Contain, or else
  any Jira admin can answer it. The answer panel and Labels on hold say "No owner found: set a backup in Settings"
  with a link.
- Remove demo is refused when the site has imported rows or print jobs the demo did not create, and points to
  **Keep the projects, remove the demo data** instead.
- Label reading splits a closing "may contain" sentence joined to the ingredient list by a comma, so its allergens
  are read as precautionary, not as ingredients.
- Fixed a type error in the rules package tests and refreshed the test counts in the testing guide.

## 2.0.0 (production), 15 Dec 2026

First production release.

**In Jira**
- Supplier change request type in Jira Service Management; notes as text, pasted email or PDF.
- Change panel with every field read from the note and its exact quote, the allergen difference and every affected
  product, label and print job.
- Holds on label print jobs: On hold status, the Allergen hold field, a JQL-searchable hold property, one comment and
  one notification to one named owner.
- Send to print validator that blocks a held job and names who must answer.
- Answer panel: Change the label (with the new Contains line and a linked Label update), Reject the ingredient,
  Not affected (reason required). "May contain" refused as a fix for an allergen in the recipe.
- Owner choice: label owner, last approver, recent contributor through Teamwork Graph, line backup; escalation after
  a set time.

**Pages**
- Labels on hold (live), Label check with the precautionary label register and the printer's proof check, Allergen
  matrix with a customer questionnaire, Supplier statements with reconfirmation requests, a what-if preview and
  Recall watch, Audit record export, CSV Import, Settings and Results.
- Hartwell Bakehouse demo build and removal, and film data for screenshots.

**Phone**
- Packet check: barcode and ingredient panel read on the device, missing allergens marked on the packet, a
  confidence gate, upload and paste fallbacks, optional photo saved for 30 days.

**Rovo**
- Agent, five read-only actions, a skill and an MCP server.

**Rules and evidence**
- Rules package for US, EU, UK, Canada and Australia/New Zealand with a source on every row, frozen and checked by a
  golden test.
- Evaluations: real labels, supplier-swap test, model-alone baseline, note reading, recall replay, packet check,
  soak, ablation and the recall study. Every number in the docs and on the site is generated from their results.

**Platform**
- No external permissions; eligible for Runs on Atlassian. Recall data ships as a snapshot with each release.
