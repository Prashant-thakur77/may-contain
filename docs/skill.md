---
name: may-contain-supplier-change-check
description: Check a supplier change notice or an ingredient list against the labels in a Jira site that runs the May Contain app, using its MCP tools. Use when someone pastes a supplier email, a spec change or an ingredient list and asks whether any label or print job is affected.
---

# Checking a supplier change with May Contain

May Contain is a Jira app for food makers. When a supplier changes an ingredient, it works out which printed labels no longer declare an allergen, holds those print jobs, and asks one named person to answer. Its MCP server lets an outside agent read the same facts. **Every tool is read-only.** An agent can explain a hold but can never release one; only the label owner can, in the May Contain panel on the print job.

## Connect

- Endpoint: `https://mcp.atlassian.com/forge/<appId>` (the site admin finds the app id under Connected apps). Authentication is OAuth 2.1, and every call runs with the signed-in person's own Jira permissions.
- A site admin must first turn the tools on: Atlassian Administration → Apps → Sites → (the site) → Connected apps → May Contain → Tools.

## Tools

| Tool | Input | Returns |
| --- | --- | --- |
| `mc-check-list` | `text` (an ingredient list, or the whole printed panel), `market` (US, EU, UK, CA or ANZ; optional) | `allergens[]`, `hits[{allergen, matched, rule_id, source, source_url}]`, `unknowns[{words, status}]`, `notes[]`, `caution`. For a panel also `printed_contains_line`, `in_the_list_but_not_declared[]`, `may_contain_sentence`, `may_contain[]` |
| `mc-list-holds` | `product` (name or GTIN; optional) | `count`, `enforced`, `holds[{issue, url, product, allergen, owner, why_owner, backup, age_minutes, evidence, supplier, request, state}]`, `recent_passes[]` |
| `mc-explain-hold` | `issueKey` (a print job such as `LP-1`) | `held`, `questions[{allergen, question, supplier_quote, rules[], must_answer, why_this_person, proposed_contains_line, state}]`, `how_to_answer` |
| `mc-products-using` | `ingredient` (name or supplier item code) | `products[{ingredient, product, gtin, line, label_version, contains_line, print_jobs[]}]` |
| `mc-recall-check` | `text` (a recall notice; optional) | `allergens_named[]`, `matches[{ingredient, why, matched_words, recall, allergens_in_recall[], not_on_statement_on_file[], products[]}]`. With no text it checks the FDA allergen recalls shipped with the release |
| `mc-line-plan` | `line` (a production line name; optional) | `lines[{line, fewest_full_cleans, cleans_in_name_order, run_order[{product, clean_first, because_still_on_the_line[]}]}]`, `new_to_a_line[{line, allergen, brought_by, request, neighbours_to_review[]}]`, `note` |
| `mc-label-check` | `product` (name or GTIN; optional) | `checked_at`, `market`, `counts{red, amber, green}`, `labels[{product, label_version, status, printed_contains_line, contains_line_from_todays_recipe, findings[{severity, allergen, problem, words[], rule, source, source_url}], open_holds[]}]`. Without a product, only red and amber labels, red first |
| `mc-statements-due` | `supplier` (supplier, ingredient or item code; optional) | `today`, `counts`, `due_within_days`, `needs_attention[{ingredient, supplier, status, review_by, days_left, used_in_products, reconfirmation_request}]`, `current` |

## Without a Jira site

The npm package in `packages/cli` starts a local MCP server over the same rule table, with no Jira and no network: `may-contain mcp`. Its tools are `check_ingredients`, `check_supplier_change` (old list, new list and the printed Contains line give hold, ask the supplier or pass), `check_label`, `propose_contains_line`, `plan_line_run_order`, `allergen_matrix` and `list_allergens`. They know nothing about a site's products or holds: pass the texts in. Setup is in [packages/cli/README.md](../packages/cli/README.md).

## In Rovo chat

Inside Jira, the May Contain agent has the tools above plus three that act: `mc-file-change` files a supplier's note word for word, `mc-check-bag` checks a delivered bag against the statement on file and can open a change from it, and `mc-start-drill` starts a practice hold. Rovo shows each one to the person and runs it only after they confirm. They are not MCP tools, and none can answer or release a hold.

## How to check a supplier change

1. **Find what the change touches.** Take the item code or ingredient name from the notice and call `mc-products-using`. If nothing matches, say so. Don't guess at a similar ingredient.
2. **Check the new ingredient text.** Call `mc-check-list` with the ingredient as the supplier now describes it, including any sub-ingredients in brackets, and the market the label is sold in.
3. **Compare with each label.** For every product from step 1, compare the allergens from step 2 with the product's `contains_line`. An allergen that the rules find and the Contains line does not declare is the problem to report. Quote the supplier's words and the `matched` words from the hit, and give the `rule_id` and `source`.
4. **Report unknowns as questions.** Anything in `unknowns` (for example "spices" or "natural flavour" with no breakdown) means: ask the supplier for a breakdown. It does not mean "no allergen".
5. **Check what May Contain has already done.** Call `mc-list-holds`. If the change has already been processed, there will be a hold with the same `request`. Use `mc-explain-hold` to show the evidence and the person who must answer.

## What not to do

- Never tell anyone a product is safe for a person with an allergy. The tools list what the rules find in text; they say nothing about cross-contact in a factory.
- Never suggest adding "may contain" to fix an ingredient that is in the recipe. A precautionary statement is not a declaration, and the app refuses it.
- Never offer to release, answer or close a hold. Point the person to the print job's May Contain panel, using the `how_to_answer` link.
- Don't invent allergens, rules or sources. If a tool returns nothing, say that.

## Example

> **User:** Calder says CAL-441 is now "roasted peanuts (peanuts, peanut oil, salt)". Does that affect us?
>
> **Agent:** calls `mc-products-using {ingredient: "CAL-441"}`, which returns Harvest Crunch Cookies (label v3, "CONTAINS: WHEAT, MILK, SOY.") and Honey Oat Bars. Then `mc-check-list {text: "ROASTED PEANUTS (PEANUTS, PEANUT OIL, SALT)", market: "US"}` returns Peanut, matched "PEANUTS" by rule `peanut.name.peanut`. Then `mc-list-holds` shows LP-1 and LP-2 are already held.
>
> "Yes. Both products use CAL-441, and neither label declares peanut. May Contain has held both print jobs (LP-1, LP-2). The owner of the Harvest Crunch Cookies label has to answer in the May Contain panel on LP-1."
