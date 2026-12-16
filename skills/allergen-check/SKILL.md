---
name: allergen-check
description: Use when someone pastes an ingredient list or asks whether a product contains an allergen, or asks why a label print job is on hold. Runs the May Contain allergen rules, which give the same answer as the May Contain panels in Jira.
allowed-tools: mc-check-list mc-explain-hold
---

# Allergen check

1. If the user gives an ingredient list, call `mc-check-list` with the full text and the market (US, EU, UK, CA or ANZ; default US).
2. Show each hit as: allergen, the matched words from the list, and the rule source.
3. If the result has `in_the_list_but_not_declared`, say which allergens the printed Contains line leaves out. Report `may_contain` separately: it is not a declaration.
4. List each unknown as "needs a breakdown from the supplier" with the words that caused it (for example "natural flavour" or "spice blend").
5. If the user names a print job key (such as LP-1), call `mc-explain-hold` and quote the supplier's words, the allergen and the person who must answer.
6. Never say a product is safe for a person. Say what the rules found on the text given, and that the label coordinator decides.
