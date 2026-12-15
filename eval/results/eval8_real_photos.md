# Eval 8: packet check on real packet photos

Public photos of real ingredient panels from Open Food Facts, taken by contributors, each compared with the ingredient text typed for the same product. headless Chromium (Playwright), tesseract.js worker mode with the app's settings, barcode as in the app.

Reference: the rules engine (US market) on the typed text (list plus Contains statement; "may contain" wording left out). Photo: the allergens the packet check would show for the photo (the printed list plus the CONTAINS line, text-only, because these products are not in the catalog).

Two sets. **Dev**: the first 45 photos. Every failure on them was looked at, and the fixes listed below were made on them, so their "after" numbers are tuned and flatter the app. **Held-out**: 45 other photos chosen afterwards by the same rule with a different seed (no dev barcode; pool pages 1-12 so the fish stratum could be filled), run once with the finished pipeline. The held-out numbers are the ones to quote.

A later rules fix splits a "may contain" sentence joined to the list by a comma (the held-out miss on 4000417702005 below); it came after the held-out run, the held-out set was not run again, and its numbers do not reflect it.

## Results

| Measure | Held-out (headline) | Dev, before (as first published) | Dev, before (re-scored with the fixed reference) | Dev, after |
| --- | --- | --- | --- | --- |
| Photos tested | 45 | 45 | 45 | 45 |
| Verdict shown (passed the confidence gate) | 23 | 16 | 16 | 27 |
| No verdict (grey) | 22 | 29 | 29 | 18 |
| Verdict shown, allergens exactly as in the typed text | 20 of 23 | 10 of 16 | 12 of 16 | 26 of 27 |
| **Unsafe**: verdict shown but an allergen in the typed text is missing | **2** (3 allergens) | **3** (14 allergens) | **1** (2 allergens) | **0** (0 allergens) |
| Unsafe, leaving out misses where the reference, not the photo reading, is wrong (checked by eye) | 0 (2 left out) | 1 (2 left out) | 1 (0 left out) | 0 (0 left out) |
| Verdict shown with an extra allergen not in the typed text | 1 (1 allergen) | 3 (4 allergens) | 3 (4 allergens) | 1 (1 allergen) |
| Allergens in the typed text found on the photo, across shown verdicts | 35 of 38 | 29 of 43 | 29 of 31 | 36 of 36 |
| Barcode read from the ingredients photo | 4 | 0 | – | 0 |
| Median time per photo (desktop, headless) | 1.5 s | 0.8 s | – | 1.5 s |

"Before, re-scored" keeps the photo results of the first run but scores them against the current reference: the rules fix below changed the reference allergens of 2 dev products, whose typed text has a "may contain" sentence the old rules read as ingredients.

## Changes made on the dev set

- Rules (every paste and label check, not only photos): a precautionary sentence followed by an advisory sentence ("Caution: ...", "Store in ...", "Made in Canada") is split off, and so is one introduced by a reason clause ("Due to processing on shared equipment, may contain ..."). An advisory sentence that names an allergen is never skipped.
- Gate: no verdict when no CONTAINS line was read and the read looks partial: the text stops mid-list (on a comma, an open bracket, a colon or a joining word), or two lines of the list are more than 2.5 line heights apart (OCR skipped the lines between).
- Gate: no verdict when a second ingredient list in English follows the first (a variety pack); a second list in another language is cut off instead.
- Cleaning: a stray full stop next to a comma or colon is dropped ("WATER,." and "SOY.:"), a split "I NGREDIENTS" heading is joined, "AY CONTAIN" becomes "MAY CONTAIN", words joined in the facility sentence are split ("INA FACILITY", "ALSOUSES"), "OH" after an oil name becomes "OIL", and two known words run together are split ("COCOAPOWDER").
- Panel cut: without a CONTAINS line, a full stop followed by more list words is read as a comma; a full stop inside brackets that close soon after ("S. THERMOPHILUS") does not end the list; "may contain" after a closing bracket with no full stop starts a new sentence; "Made in <country>" is no longer kept as a precautionary sentence.
- Gate vocabulary: 968 words found in at least 3 of the 2,645 US ingredient lists in eval/labels.json, plus about 360 British spellings, herbs, spices, teas, produce, grains and additives.
- OCR: when the first read fails the gate, a second read of a contrast-stretched grey copy at 1.5 times the size; it is used only if it passes the same gate.

## Held-out set: every miss, extra and grey photo

Selection: `eval/data/eval8_photos_heldout.json` (chosen 2026-12-15). Run 2026-12-15T09:17:33.061Z.

### Every miss (verdict shown, allergen missing)

- **4000417702005** (page showed "No CONTAINS line found", allergens: milk, soy, tree_nut): missed **egg**. Automatic: read_as_may_contain. Review: reference wrong. Checked on the photo: the English panel ends with a may-contain sentence (peanuts, other nuts, cereals with gluten, other milk products, egg). The typed text has the same sentence but joined to the list with a comma instead of a full stop, and the rules do not split a may-contain sentence that follows a comma, so the reference counted peanut and egg as ingredients. The photo read the sentence as precautionary and showed milk, soy and tree nut, which match the printed list. Found on the held-out set; not fixed, so as not to tune on it.
- **4000417702005** (page showed "No CONTAINS line found", allergens: milk, soy, tree_nut): missed **peanut**. Automatic: read_as_may_contain. Review: reference wrong. May contain only; see egg.
- **0039978001733** (page showed "No CONTAINS line found", allergens: none): missed **sesame**. Automatic: ocr_misread. Review: typed text wrong. Checked on the photo: the printed list has no sesame seeds (pumpkin and sunflower seeds only). The typed text lists sesame seeds, so it is from another version of the recipe. The photo was read right.

### Extra allergens (verdict shown, allergen not in the typed text)

- **0056600782471**: extra **wheat**. Automatic: not_in_typed. Review: ocr or panel cut. The printed allergy information sentence says the product may contain wheat. OCR lost the start of its heading, so the may-contain sentence was not split off and wheat was read as an ingredient.

### Grey (no verdict)

By the gate's reason:

- The text is blurry (mean word confidence under 70): 15 (0677210094855, 4000417025005, 5053990162765, 8410076901033, 0888849011308, 0068100896336, 4061464727755, 5740900404540, 4099100253092, 5000157076410, 5900951311505, 5010044011554, 0859480006596, 4056489152903, 0061362434858)
- Only part of the panel was read (no CONTAINS line, and the list stops mid-way or OCR skipped lines): 2 (0898999011813, 0096619488926)
- No ingredient list found: 4 (5020580016999, 5036589257530, 0057174122199, 0073491510006)
- Under 60% of the words look like ingredients: 1 (0016000442825)

### Every photo

| Barcode | Image px | OCR pass | Gate (conf / known) | Page title | Typed text allergens | Photo allergens | Missed | Extra | CER vs typed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0677210094855 | 1483x2400 | 1 | refused: blurry (62 / 1) | grey | none | – | – | – | 0.4015 |
| 4000417025005 | 2400x1168 | 1 | refused: blurry (63.5 / 0.53) | grey | egg, milk, peanut, soy, tree_nut | – | – | – | 0.3974 |
| 0013130006125 | 2400x2046 | 1 | pass (88 / 0.92) | No CONTAINS line found | wheat | wheat | none | none | 0.0963 |
| 0898999011813 | 1389x309 | 1 | refused: partial_read (86 / 0.91) | grey | none | – | – | – | 0.1829 |
| 8002210112445 | 1525x847 | 1 | pass (72.3 / 0.68) | No CONTAINS line found | milk, tree_nut | milk, tree_nut | none | none | 0.6349 |
| 0057000038571 | 1116x306 | 1 | pass (92.3 / 0.71) | No CONTAINS line found | none | none | none | none | 0.6532 |
| 5020580016999 | 1686x1680 | 1 | refused: no_list (50.3 / 0) | grey | none | – | – | – | 0.9645 |
| 0068400534273 | 1366x191 | 2 | pass (88 / 0.92) | No CONTAINS line found | none | none | none | none | 0.3372 |
| 0096619488926 | 1256x2400 | 1 | refused: partial_read (82.8 / 1) | grey | milk, soy, tree_nut | – | – | – | 0.7546 |
| 5060042641000 | 2097x273 | 1 | pass (94 / 0.9) | No CONTAINS line found | none | none | none | none | 1.1538 |
| 5053990162765 | 1517x1311 | 1 | refused: blurry (47.5 / 0.53) | grey | milk, wheat | – | – | – | 0.7277 |
| 8410076901033 | 1513x998 | 1 | refused: blurry (38.4 / 0.25) | grey | none | – | – | – | 0.9126 |
| 0888849011308 | 1081x2400 | 1 | refused: blurry (59.9 / 0.27) | grey | milk, peanut | – | – | – | 0.7448 |
| 5036589257530 | 1800x2400 | 1 | refused: no_list (59.1 / 0.33) | grey | tree_nut | – | – | – | 0.9416 |
| 0057174122199 | 1467x2207 | 1 | refused: no_list (50.1 / 0.33) | grey | none | – | – | – | 0.6522 |
| 54491014 | 842x329 | 2 | pass (76.1 / 0.75) | No CONTAINS line found | none | none | none | none | 0.4947 |
| 0068100896336 | 2400x481 | 1 | refused: blurry (58.9 / 0.6) | grey | milk | – | – | – | 0.7928 |
| 0066721028105 | 2187x979 | 1 | pass (95.1 / 1) | Not checked against the recipe: no barcode read | soy, wheat | soy, wheat | none | none | 0.0599 |
| 0055000201414 | 1590x471 | 1 | pass (87.2 / 0.9) | No CONTAINS line found | none | none | none | none | 0.0964 |
| 4061464727755 | 1681x484 | 1 | refused: blurry (24.3 / 0.07) | grey | peanut | – | – | – | 2.1304 |
| 5740900404540 | 1800x2400 | 1 | refused: blurry (69.1 / 0.89) | grey | milk | – | – | – | 1.871 |
| 0016000442825 | 2400x885 | 1 | refused: unknown_words (72.4 / 0.18) | grey | milk, peanut, soy, tree_nut | – | – | – | 0.7765 |
| 0696685120029 | 2323x1005 | 1 | pass (89.5 / 0.87) | Not checked against the recipe: no barcode read | sesame, wheat | sesame, wheat | none | none | 0.0839 |
| 5013683305589 | 2400x565 | 1 | pass (84.7 / 0.98) | No CONTAINS line found | wheat | wheat | none | none | 0.0565 |
| 0014100269588 | 2032x1099 | 1 | pass (94.9 / 0.98) | No CONTAINS line found | milk, wheat | milk, wheat | none | none | 0.0376 |
| 0815074020010 | 1217x2000 | 2 | pass (81.6 / 0.87) | No CONTAINS line found | egg | egg | none | none | 0.6524 |
| 4099100253092 | 1800x2400 | 1 | refused: blurry (60.8 / 0.71) | grey | sesame, wheat | – | – | – | 0.285 |
| 5010044002552 | 1577x1031 | 1 | pass (74.2 / 0.89) | No CONTAINS line found | sesame, soy, wheat | sesame, soy, wheat | none | none | 0.0594 |
| 5000157076410 | 881x140 | 1 | refused: blurry (67.6 / 0.71) | grey | egg | – | – | – | 0.9295 |
| 10065891 | 2400x637 | 1 | pass (87.7 / 0.96) | No CONTAINS line found | sesame | sesame | none | none | 0.578 |
| 5900951311505 | 1800x2400 | 1 | refused: blurry (37.9 / 0) | grey | egg, milk, peanut, soy, tree_nut | – | – | – | 0.8089 |
| 5010044011554 | 2400x1802 | 1 | refused: blurry (63.3 / 0.7) | grey | sesame, soy, wheat | – | – | – | 0.8875 |
| 0859480006596 | 1800x2400 | 1 | refused: blurry (46.4 / 0) | grey | fish | – | – | – | 1.9583 |
| 0056600782471 | 2236x1028 | 1 | pass (71.8 / 0.85) | No CONTAINS line found | milk, peanut, soy | milk, peanut, soy, wheat | none | wheat | 0.3492 |
| 4000417702005 | 2400x1345 | 2 | pass (80.5 / 0.92) | No CONTAINS line found | egg, milk, peanut, soy, tree_nut | milk, soy, tree_nut | egg, peanut | none | 0.2756 |
| 0071757055919 | 1812x1005 | 1 | pass (94.5 / 0.92) | No CONTAINS line found | sesame, soy, wheat | sesame, soy, wheat | none | none | 0.0394 |
| 4056489152903 | 1781x878 | 1 | refused: blurry (32.6 / 0.06) | grey | crustacean, fish | – | – | – | 1.6114 |
| 0067312005260 | 2400x389 | 1 | pass (90.2 / 0.94) | Not declared: MILK, SOY, WHEAT | egg, milk, soy, wheat | egg, milk, soy, wheat | none | none | 0.1956 |
| 0039978001733 | 984x260 | 1 | pass (94.7 / 1) | No CONTAINS line found | sesame | none | sesame | none | 0.1647 |
| 0073491510006 | 1617x448 | 1 | refused: no_list (43 / 0) | grey | egg, milk | – | – | – | 0.9759 |
| 8004030347779 | 2400x323 | 1 | pass (72 / 0.8) | No CONTAINS line found | fish | fish | none | none | 0.7015 |
| 0061362434858 | 1036x1118 | 1 | refused: blurry (65.5 / 0.16) | grey | fish | – | – | – | 0.7105 |
| 5035272937520 | 1800x2400 | 1 | pass (72.5 / 0.84) | No CONTAINS line found | fish, sesame, soy, wheat | fish, sesame, soy, wheat | none | none | 0.2265 |
| 0061362436517 | 1247x1670 | 1 | pass (82.4 / 0.92) | No CONTAINS line found | fish | fish | none | none | 0.5035 |
| 5000111041843 | 2084x1157 | 1 | pass (92.5 / 1) | No CONTAINS line found | fish | fish | none | none | 0.292 |

## Dev set: every miss, extra and grey photo

Selection: `eval/data/eval8_photos.json` (chosen 2026-12-15). Run 2026-12-15T09:08:35.697Z.

### Every miss (verdict shown, allergen missing)

None.


### Extra allergens (verdict shown, allergen not in the typed text)

- **0037600110723**: extra **soy**. Automatic: typed_not_counted. Review: ocr or panel cut. The printed list has hydrogenated vegetable oil with its oils in brackets (cottonseed, soybean, rapeseed). OCR garbled the opening bracket and the first oil, so soybean was no longer read as one of the oils and was flagged as soy.

### Grey (no verdict)

By the gate's reason:

- The text is blurry (mean word confidence under 70): 12 (4052917958390, 50184385, 5201054017418, 0859162007606, 0068100083293, 5900085011012, 0068100084276, 0055991040863, 0770333222027, 8850620888012, 8004030344938, 0096619977819)
- Under 60% of the words look like ingredients: 3 (4056489695318, 3451790988677, 8000500310397)
- Only part of the panel was read (no CONTAINS line, and the list stops mid-way or OCR skipped lines): 1 (0060885000489)
- No ingredient list found: 1 (0722252100900)
- More than one ingredient list in English in the picture: 1 (0065172939503)

By what is in the photo (sorted by eye, eval/data/eval8_review.json):

- The selected "English" ingredients photo shows a panel in another language: 4
  - 4056489695318: Dutch panel.
  - 3451790988677: French panel.
  - 8000500310397: German panel.
  - 5900085011012: Polish panel.
- Bilingual or multilingual panel: the other language lowers the known-word share or mixes into the list: 5
  - 0859162007606: English and French, glossy and curved.
  - 0068100083293: English and French in small type on a curved jar.
  - 0065172939503: Several products on one panel, English and French, small type. Refused: more than one English ingredient list.
  - 0770333222027: English and French; the heading line is slanted and OCR started mid-list.
  - 8850620888012: Six-language fish sauce label on a curved bottle.
- Panel small in the frame (whole packet, lid, box side) or on a curved, glossy pack: 7
  - 4052917958390: Whole tin, panel small and curved.
  - 50184385: Round lid; mostly branding, the list is small and curved.
  - 5201054017418: Whole tub; the panel is a few millimetres tall in the photo.
  - 0722252100900: Bag on a towel, rotated, the panel unreadably small.
  - 0055991040863: Bag, rotated, small curved type.
  - 8004030344938: Narrow side of a box; the type is tiny.
  - 0096619977819: Strip from a curved can, partly cut off.
- Blurred, low-contrast or cut off by the crop: 2
  - 0060885000489: Soft, dim photo; OCR skipped lines of the list and read no Contains statement. Refused as a partial read (it was an unsafe verdict in the first run).
  - 0068100084276: Motion blur.

### Every photo

| Barcode | Image px | OCR pass | Gate (conf / known) | Page title | Typed text allergens | Photo allergens | Missed | Extra | CER vs typed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 5057967395071 | 2400x955 | 1 | pass (81.9 / 0.83) | No CONTAINS line found | wheat | wheat | none | none | 0.3427 |
| 5060088700105 | 1083x993 | 1 | pass (74.9 / 0.83) | No CONTAINS line found | peanut, tree_nut | peanut, tree_nut | none | none | 0.8963 |
| 0070177075101 | 1805x301 | 1 | pass (87.6 / 1) | No CONTAINS line found | none | none | none | none | 0.1484 |
| 8006380226001 | 968x72 | 1 | pass (94.7 / 0.93) | No CONTAINS line found | milk, soy, tree_nut | milk, soy, tree_nut | none | none | 0.1143 |
| 3178530402995 | 2400x904 | 1 | pass (87.3 / 0.93) | No CONTAINS line found | egg, milk, wheat | egg, milk, wheat | none | none | 0.0627 |
| 0064144043156 | 697x882 | 1 | pass (87.4 / 0.93) | Not checked against the recipe: no barcode read | milk, soy, wheat | milk, soy, wheat | none | none | 1.5758 |
| 0060383708825 | 2234x374 | 1 | pass (71.9 / 1) | No CONTAINS line found | peanut | peanut | none | none | 0.4333 |
| 3245550078674 | 1093x436 | 1 | pass (88.8 / 0.97) | No CONTAINS line found | milk, soy | milk, soy | none | none | 0.1181 |
| 0068110030768 | 1814x752 | 1 | pass (84 / 0.86) | No CONTAINS line found | soy, tree_nut, wheat | soy, tree_nut, wheat | none | none | 0.3023 |
| 4052917958390 | 2398x2400 | 1 | refused: blurry (56.6 / 0.5) | grey | none | – | – | – | 0.5422 |
| 0096619165049 | 1150x371 | 1 | pass (83.7 / 0.96) | No CONTAINS line found | none | none | none | none | 0.1429 |
| 0879890002995 | 1171x1999 | 1 | pass (77.6 / 0.97) | Not checked against the recipe: no barcode read | sesame, soy | sesame, soy | none | none | 0.1134 |
| 0055712465777 | 1079x1243 | 1 | pass (89.4 / 0.96) | Not checked against the recipe: no barcode read | tree_nut, wheat | tree_nut, wheat | none | none | 0.4314 |
| 4056489695318 | 2400x998 | 1 | refused: unknown_words (73 / 0.08) | grey | none | – | – | – | 0.7938 |
| 0061483000406 | 1547x609 | 1 | pass (93.8 / 1) | No CONTAINS line found | none | none | none | none | 0.4667 |
| 0060885000489 | 929x1129 | 1 | refused: partial_read (80.4 / 0.94) | grey | sesame, soy, wheat | – | – | – | 0.6656 |
| 50184385 | 1856x1558 | 1 | refused: blurry (54.7 / 0.5) | grey | wheat | – | – | – | 0.8021 |
| 5059697736582 | 2400x744 | 2 | pass (74.3 / 0.73) | No CONTAINS line found | none | none | none | none | 1 |
| 5201054017418 | 1800x2400 | 1 | refused: blurry (38.3 / 0.13) | grey | milk | – | – | – | 0.8614 |
| 3451790988677 | 1007x442 | 1 | refused: unknown_words (73 / 0) | grey | milk | – | – | – | 0.9184 |
| 0037466014630 | 2201x890 | 1 | pass (88.9 / 0.82) | No CONTAINS line found | none | none | none | none | 1.1842 |
| 8005110060007 | 2368x465 | 1 | pass (91.8 / 0.75) | No CONTAINS line found | none | none | none | none | 0.5 |
| 5411188121213 | 1673x1446 | 1 | pass (91.4 / 0.89) | No CONTAINS line found | milk, soy | milk, soy | none | none | 0.1722 |
| 8000500310397 | 2400x1342 | 1 | refused: unknown_words (72.5 / 0) | grey | milk, soy, tree_nut, wheat | – | – | – | 0.9354 |
| 0859162007606 | 2400x1224 | 1 | refused: blurry (68.3 / 0.21) | grey | egg, tree_nut | – | – | – | 0.9143 |
| 0898999010007 | 2400x580 | 1 | pass (73.9 / 0.8) | No CONTAINS line found | none | none | none | none | 0.58 |
| 0068100083293 | 1800x2400 | 1 | refused: blurry (63.6 / 0.5) | grey | peanut | – | – | – | 0.956 |
| 0853496008124 | 1292x755 | 1 | pass (93.4 / 0.87) | No CONTAINS line found | none | none | none | none | 0.171 |
| 5900085011012 | 1062x841 | 1 | refused: blurry (60.3 / 0) | grey | egg | – | – | – | 0.8249 |
| 0722252100900 | 1800x2400 | 1 | refused: no_list (22.3 / 0) | grey | peanut, soy | – | – | – | 0.9775 |
| 5000184321064 | 847x1613 | 1 | pass (81.7 / 1) | No CONTAINS line found | egg | egg | none | none | 0.9237 |
| 0705599011610 | 2400x688 | 1 | pass (94.2 / 1) | Not checked against the recipe: no barcode read | milk, wheat | milk, wheat | none | none | 0.4725 |
| 5000184321071 | 892x636 | 2 | pass (83.9 / 0.9) | No CONTAINS line found | egg | egg | none | none | 0.5136 |
| 0068100084276 | 893x786 | 1 | refused: blurry (22.5 / 0) | grey | peanut | – | – | – | 0.761 |
| 0065172939503 | 2400x1800 | 1 | refused: multiple_lists (84.4 / 1) | grey | sesame, tree_nut | – | – | – | 0.55 |
| 0055991040863 | 1800x2400 | 1 | refused: blurry (34.5 / 0) | grey | sesame, wheat | – | – | – | 0.8578 |
| 0037600110723 | 1200x698 | 1 | pass (77.9 / 0.81) | No CONTAINS line found | peanut | peanut, soy | none | soy | 0.5729 |
| 0096619316212 | 1777x1663 | 1 | pass (74.4 / 0.76) | Not checked against the recipe: no barcode read | sesame, wheat | sesame, wheat | none | none | 0.4651 |
| 0770333222027 | 2400x713 | 1 | refused: blurry (51 / 0.25) | grey | sesame | – | – | – | 0.7396 |
| 0070303022160 | 2400x300 | 1 | pass (94.6 / 0.86) | Not checked against the recipe: no barcode read | fish | fish | none | none | 0.9375 |
| 0066019800109 | 1035x1163 | 1 | pass (76 / 0.91) | Not checked against the recipe: no barcode read | egg, fish, milk | egg, fish, milk | none | none | 0.196 |
| 8850620888012 | 1375x691 | 1 | refused: blurry (54.7 / 0.3) | grey | fish | – | – | – | 4.375 |
| 0859480006589 | 1807x2400 | 1 | pass (81.1 / 0.6) | Not checked against the recipe: no barcode read | fish | fish | none | none | 0.4318 |
| 8004030344938 | 414x2000 | 1 | refused: blurry (20.2 / 0.05) | grey | fish | – | – | – | 10.8 |
| 0096619977819 | 2400x464 | 1 | refused: blurry (59.4 / 0.5) | grey | fish | – | – | – | 1.1897 |

## Method and limits

- Photos: the full-size selected English ingredients image of each product on Open Food Facts (the crop a contributor chose from their own photo). Not stored in this repository; eval/eval8_real_photos_fetch.mjs downloads them from the URLs in the selection files.
- Sets: dev (eval/data/eval8_photos.json, seed eval8-2026) was used to find and fix failures. Held-out (eval/data/eval8_photos_heldout.json, seed eval8-heldout-2026, dev barcodes excluded, same pool, filters and strata) was selected after the fixes and run once.
- Photo path: the packet check upload path on the whole image (canvasFromFile, barcodeFromCanvas, readPhoto: OCR, and a second OCR read of an enhanced copy when the first fails the gate, readingFromOcr with the confidence gate and panel cut, computeVerdict without a catalog match).
- Verdict shown: the confidence gate passed, so the page lists the allergens it read. Grey: the gate refused, no allergen verdict.
- Photo allergens: the allergens the rules found in the printed list read from the photo, plus those on the CONTAINS line read from it.
- Reference allergens: the rules engine on the typed text after the same cleaning (list plus Contains statement; not "may contain" wording), US market.
- Unsafe: a verdict was shown and an allergen in the reference is not among the photo allergens. Extra: the reverse.
- The typed text is written by volunteers and can be out of date or wrong, and the rules engine can misread it (the reference is the engine's reading, not a hand count). Each miss and extra was checked against the photo by eye (eval/data/eval8_review.json). Misses blamed on the reference are still counted as unsafe; a second count leaves them out.
- Selected crops vary from a whole side of a box to one strip of text; many are low resolution. This is closer to a phone photo of a panel than the synthetic renders, but it is not the in-app camera flow (no guide box, no retake).
- Open Food Facts typed text and photos are not always of the same label version.
- This eval counts every photo that passed the gate as a verdict shown, because the page then lists the allergens it read. Eval 6 counts a text-only result with nothing missing as grey (the page shows it in grey, e.g. "No CONTAINS line found").
