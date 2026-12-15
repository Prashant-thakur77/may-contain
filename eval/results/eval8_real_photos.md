# Eval 8: packet check on real packet photos

Photos: 45 selected ingredient photos of real packets from Open Food Facts, taken by contributors (selection rule in `eval/data/eval8_photos.json`, chosen 2026-12-15). Run 2026-12-15T08:23:38.693Z. headless Chromium (Playwright), tesseract.js worker mode with the app's settings, barcode as in the app.

Reference: the rules engine (US market) on the ingredients text a contributor typed for the same product (list plus Contains statement; "may contain" wording left out). Photo: the allergens the packet check would show for this photo (the printed list plus the CONTAINS line, text-only, because these products are not in the catalog).

## Results

| Measure | Count |
| --- | --- |
| Photos tested | 45 |
| Verdict shown (passed the confidence gate) | 16 |
| No verdict: "Can't read clearly" (grey) | 29 |
| Verdict shown, allergens exactly as in the typed text | 10 of 16 |
| **Unsafe**: verdict shown but an allergen in the typed text is missing | **3** of 16 (14 allergens) |
| Unsafe, leaving out misses where the reference, not the photo reading, is wrong (checked by eye) | 1 (2 left out) |
| Verdict shown with an extra allergen not in the typed text | 3 (4 allergens) |
| Allergens in the typed text found on the photo, across shown verdicts | 29 of 43 |
| Barcode read from the ingredients photo (rarely in frame) | 0 |
| Median time per photo (desktop, headless) | 0.8 s |

## Every miss (verdict shown, allergen missing)

- **0060885000489** (page showed "No CONTAINS line found", allergens: wheat): missed **sesame**. Automatic: not_read (none of "SESAME SEEDS" found in the OCR text). Review: ocr or panel cut. The photo is soft and dim. OCR returned only the first lines of the panel (up to 'Roasted garlic', and it skipped the 'Sunflower seeds, Wheat gluten' line); 'Soy lecithin', 'Topping: Sesame seeds' and the printed 'Contains: Wheat, Soy, Sesame seeds.' were never read. The gate passed on the part it did read (confidence 80, 76% known words), so the page listed WHEAT only, under the title 'No CONTAINS line found'.
- **0060885000489** (page showed "No CONTAINS line found", allergens: wheat): missed **soy**. Automatic: not_read (none of "SOY" found in the OCR text). Review: ocr or panel cut. Same photo: soy lecithin and the Contains line are in the unread lower half.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **crustacean**. Automatic: read_as_may_contain ("CRUSTACEAN SHELLFISH" was read but landed in the may-contain sentence). Review: reference wrong. The panel and the typed text both say 'Allergy Advice: May Contain: Wheat, Milk, Peanuts, Tree Nuts, Soybeans, Sesame, Egg, Fish and Crustacean Shellfish', followed by 'Caution: Stems may be hard when chewing'. The rules engine does not split that precautionary sentence off the typed text (the 'Caution' sentence after it stops the split), so the reference lists all nine. The photo path cut the panel at the end of the may-contain sentence and read it correctly as precautionary: no allergen is an ingredient.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **egg**. Automatic: read_as_may_contain ("EGG" was read but landed in the may-contain sentence). Review: reference wrong. May contain only; see crustacean.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **fish**. Automatic: read_as_may_contain ("FISH" was read but landed in the may-contain sentence). Review: reference wrong. May contain only; see crustacean.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **milk**. Automatic: read_as_may_contain ("MILK" was read but landed in the may-contain sentence). Review: reference wrong. May contain only; see crustacean.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **peanut**. Automatic: read_as_may_contain ("PEANUTS" was read but landed in the may-contain sentence). Review: reference wrong. May contain only; see crustacean.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **sesame**. Automatic: read_as_may_contain ("SESAME" was read but landed in the may-contain sentence). Review: reference wrong. May contain only; see crustacean.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **soy**. Automatic: read_as_may_contain ("SOYBEANS" was read but landed in the may-contain sentence). Review: reference wrong. May contain only; see crustacean.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **tree_nut**. Automatic: read_as_may_contain ("TREE NUTS" was read but landed in the may-contain sentence). Review: reference wrong. May contain only; see crustacean.
- **0853496008124** (page showed "No CONTAINS line found", allergens: none): missed **wheat**. Automatic: read_as_may_contain ("WHEAT" was read but landed in the may-contain sentence). Review: reference wrong. May contain only; see crustacean.
- **0705599011610** (page showed "Not checked against the recipe: no barcode read", allergens: milk, wheat): missed **egg**. Automatic: cut_from_panel ("EGG" was read, but the panel cut (INGREDIENTS to the first full stop or CONTAINS sentence) left it out). Review: reference wrong. The panel reads 'Contains milk and wheat. Due to processing on shared equipment, may contain trace amounts of egg, soy, and tree nuts.' The rules engine does not recognise 'Due to processing on shared equipment' as the start of a precautionary sentence, so on the typed text it counts egg, soy and tree nuts as ingredients. The photo path stopped the panel after the Contains sentence and showed milk and wheat, which matches the printed list.
- **0705599011610** (page showed "Not checked against the recipe: no barcode read", allergens: milk, wheat): missed **soy**. Automatic: cut_from_panel ("SOY" was read, but the panel cut (INGREDIENTS to the first full stop or CONTAINS sentence) left it out). Review: reference wrong. May contain only; see egg.
- **0705599011610** (page showed "Not checked against the recipe: no barcode read", allergens: milk, wheat): missed **tree_nut**. Automatic: cut_from_panel ("TREE NUTS" was read, but the panel cut (INGREDIENTS to the first full stop or CONTAINS sentence) left it out). Review: reference wrong. May contain only; see egg.

## Extra allergens (verdict shown, allergen not in the typed text)

- **0068110030768**: extra **sesame**. not_in_typed (photo list matched "SESAME", which is not in the typed text). Review: ocr or panel cut. Printed 'May contain: other Tree nuts, Sesame.' OCR read 'AY CONTAIN' (the M lost) and 'Contains' as 'A AINS', so neither statement was recognised and the may-contain words were read as part of the list. The typed text has the list only.
- **0879890002995**: extra **milk**. typed_not_counted ("MILK" is in the typed text, but the rules did not count it there (a may-contain sentence, or an exempt refined oil)). Review: ocr or panel cut. Printed 'PRODUCED IN A FACILITY THAT ALSO USES MILK AND TREE NUTS.' OCR joined words ('INA', 'ALSOUSES') and added ':' after the Contains line's full stop, so the facility sentence was not recognised and its allergens were read as ingredients.
- **0879890002995**: extra **tree_nut**. typed_not_counted ("TREE NUTS" is in the typed text, but the rules did not count it there (a may-contain sentence, or an exempt refined oil)). Review: ocr or panel cut. Same facility sentence as milk.
- **0066019800109**: extra **soy**. typed_not_counted ("SOYBEAN" is in the typed text, but the rules did not count it there (a may-contain sentence, or an exempt refined oil)). Review: ocr or panel cut. Printed 'soybean oil' was read as 'SOYBEAN OH;', so the refined-oil exemption no longer applied and soy was flagged.

## Grey (no verdict)

By the gate's reason:

- Only N% of the words look like ingredients.: 11 (5060088700105, 0070177075101, 0096619165049, 4056489695318, 3451790988677, 0037466014630, 8005110060007, 8000500310397, 0065172939503, 0096619316212, 0859480006589)
- The text is blurry (confidence N of N).: 14 (4052917958390, 50184385, 5059697736582, 5201054017418, 0859162007606, 0068100083293, 5900085011012, 5000184321071, 0068100084276, 0055991040863, 0770333222027, 8850620888012, 8004030344938, 0096619977819)
- No ingredient list found in the picture.: 4 (0061483000406, 0722252100900, 5000184321064, 0037600110723)

By what is in the photo (sorted by eye, eval/data/eval8_review.json):

- The selected "English" ingredients photo shows a panel in another language: 4
  - 4056489695318: Dutch panel.
  - 3451790988677: French panel.
  - 8000500310397: German panel.
  - 5900085011012: Polish panel.
- Bilingual or multilingual panel: the other language lowers the known-word share or mixes into the list: 7
  - 0037466014630: English and French lists in pale grey type.
  - 0859162007606: English and French, glossy and curved.
  - 0068100083293: English and French in small type on a curved jar.
  - 0065172939503: Several products on one panel, English and French, small type.
  - 0096619316212: Long English and French lists on a wrinkled bag (47% known).
  - 0770333222027: English and French; the heading line is slanted and OCR started mid-list.
  - 8850620888012: Six-language fish sauce label on a curved bottle.
- Panel small in the frame (whole packet, lid, box side) or on a curved, glossy pack: 8
  - 4052917958390: Whole tin, panel small and curved.
  - 50184385: Round lid; mostly branding, the list is small and curved.
  - 5201054017418: Whole tub; the panel is a few millimetres tall in the photo.
  - 0722252100900: Bag on a towel, rotated, the panel unreadably small.
  - 0055991040863: Bag, rotated, small curved type.
  - 0859480006589: Curved can, small type beside the nutrition table.
  - 8004030344938: Narrow side of a box; the type is tiny.
  - 0096619977819: Strip from a curved can, partly cut off.
- Blurred, low-contrast or cut off by the crop: 3
  - 5059697736582: Faded strip, most of the list cut off by the crop.
  - 8005110060007: Strip cut off half way through the list.
  - 0068100084276: Motion blur.
- A clear English panel that the pipeline lost (see note): 7
  - 5060088700105: Clear panel headed "My ingredients" in a script font; 58% known words, just under the 60% gate.
  - 0070177075101: Clear herbal tea panel; words like lemongrass, fennel and blackberry leaves are not in the gate vocabulary (48% known).
  - 0096619165049: Sharp panel of organic spices; "ORGANIC" and most herb names are not in the gate vocabulary (27% known).
  - 0061483000406: "Ingredients: Coconut milk, Water, Guar gum." is small in the frame; OCR read a stray "." before "I NGREDIENTS" (split heading), so the panel cut found nothing.
  - 5000184321064: Clear panel; OCR read "WATER,." (a comma as a full stop), so the panel cut stopped after three words.
  - 5000184321071: Large, sharp, condensed bold type on a ridged yellow label; OCR confidence 26.
  - 0037600110723: Large clear type; OCR read the commas after "PEANUTS" and "SUGAR" as full stops, so the panel cut stopped at "ROASTED PEANUTS."

## Every photo

| Barcode | Image px | Gate (conf / known) | Page title | Typed text allergens | Photo allergens | Missed | Extra | CER vs typed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 5057967395071 | 2400x955 | pass (81.9 / 0.72) | No CONTAINS line found | wheat | wheat | none | none | 0.3427 |
| 5060088700105 | 1083x993 | refused (74.9 / 0.58) | grey: Can't read clearly. Try flatter or brighter | peanut, tree_nut | – | – | – | 0.8963 |
| 0070177075101 | 1805x301 | refused (87.6 / 0.48) | grey: Can't read clearly. Try flatter or brighter | none | – | – | – | 0.1484 |
| 8006380226001 | 968x72 | pass (94.7 / 0.93) | No CONTAINS line found | milk, soy, tree_nut | milk, soy, tree_nut | none | none | 0.1143 |
| 3178530402995 | 2400x904 | pass (87.3 / 0.61) | No CONTAINS line found | egg, milk, wheat | egg, milk, wheat | none | none | 0.0627 |
| 0064144043156 | 697x882 | pass (87.4 / 0.77) | Not checked against the recipe: no barcode read | milk, soy, wheat | milk, soy, wheat | none | none | 1.5758 |
| 0060383708825 | 2234x374 | pass (71.9 / 0.75) | No CONTAINS line found | peanut | peanut | none | none | 0.4333 |
| 3245550078674 | 1093x436 | pass (88.8 / 0.9) | No CONTAINS line found | milk, soy | milk, soy | none | none | 0.1181 |
| 0068110030768 | 1814x752 | pass (84 / 0.76) | No CONTAINS line found | soy, tree_nut, wheat | sesame, soy, tree_nut, wheat | none | sesame | 1.8605 |
| 4052917958390 | 2398x2400 | refused (56.6 / 0.39) | grey: Can't read clearly. Try flatter or brighter | none | – | – | – | 0.5422 |
| 0096619165049 | 1150x371 | refused (83.7 / 0.27) | grey: Can't read clearly. Try flatter or brighter | none | – | – | – | 0.2595 |
| 0879890002995 | 1171x1999 | pass (77.6 / 0.72) | No CONTAINS line found | sesame, soy | milk, sesame, soy, tree_nut | none | milk, tree_nut | 0.1271 |
| 0055712465777 | 1079x1243 | pass (89.4 / 0.89) | Not checked against the recipe: no barcode read | tree_nut, wheat | tree_nut, wheat | none | none | 0.4314 |
| 4056489695318 | 2400x998 | refused (73 / 0.08) | grey: Can't read clearly. Try flatter or brighter | none | – | – | – | 0.7938 |
| 0061483000406 | 1547x609 | refused (93.8 / 0) | grey: Can't read clearly. Try flatter or brighter | none | – | – | – | 0.9667 |
| 0060885000489 | 929x1129 | pass (80.4 / 0.76) | No CONTAINS line found | sesame, soy, wheat | wheat | sesame, soy | none | 0.6656 |
| 50184385 | 1856x1558 | refused (46.4 / 0.33) | grey: Can't read clearly. Try flatter or brighter | wheat | – | – | – | 1.599 |
| 5059697736582 | 2400x744 | refused (63.5 / 0.55) | grey: Can't read clearly. Try flatter or brighter | none | – | – | – | 1.0217 |
| 5201054017418 | 1800x2400 | refused (38.3 / 0.13) | grey: Can't read clearly. Try flatter or brighter | milk | – | – | – | 0.8614 |
| 3451790988677 | 1007x442 | refused (73 / 0) | grey: Can't read clearly. Try flatter or brighter | milk | – | – | – | 0.9184 |
| 0037466014630 | 2201x890 | refused (88.9 / 0.41) | grey: Can't read clearly. Try flatter or brighter | none | – | – | – | 3.1579 |
| 8005110060007 | 2368x465 | refused (91.8 / 0.25) | grey: Can't read clearly. Try flatter or brighter | none | – | – | – | 0.5 |
| 5411188121213 | 1673x1446 | pass (91.4 / 0.77) | No CONTAINS line found | milk, soy | milk, soy | none | none | 0.136 |
| 8000500310397 | 2400x1342 | refused (72.5 / 0) | grey: Can't read clearly. Try flatter or brighter | milk, soy, tree_nut, wheat | – | – | – | 0.9354 |
| 0859162007606 | 2400x1224 | refused (68.3 / 0.21) | grey: Can't read clearly. Try flatter or brighter | egg, tree_nut | – | – | – | 0.9143 |
| 0898999010007 | 2400x580 | pass (73.9 / 0.8) | No CONTAINS line found | none | none | none | none | 0.58 |
| 0068100083293 | 1800x2400 | refused (63.6 / 0.5) | grey: Can't read clearly. Try flatter or brighter | peanut | – | – | – | 0.956 |
| 0853496008124 | 1292x755 | pass (93.4 / 0.74) | No CONTAINS line found | crustacean, egg, fish, milk, peanut, sesame, soy, tree_nut, wheat | none | crustacean, egg, fish, milk, peanut, sesame, soy, tree_nut, wheat | none | 0.171 |
| 5900085011012 | 1062x841 | refused (60.3 / 0) | grey: Can't read clearly. Try flatter or brighter | egg | – | – | – | 0.8249 |
| 0722252100900 | 1800x2400 | refused (22.3 / 0) | grey: Can't read clearly. Try flatter or brighter | peanut, soy | – | – | – | 0.9775 |
| 5000184321064 | 847x1613 | refused (81.7 / 1) | grey: Can't read clearly. Try flatter or brighter | egg | – | – | – | 0.8168 |
| 0705599011610 | 2400x688 | pass (94.2 / 0.68) | Not checked against the recipe: no barcode read | egg, milk, soy, tree_nut, wheat | milk, wheat | egg, soy, tree_nut | none | 0.4725 |
| 5000184321071 | 892x636 | refused (25.6 / 0.06) | grey: Can't read clearly. Try flatter or brighter | egg | – | – | – | 0.8545 |
| 0068100084276 | 893x786 | refused (22.5 / 0) | grey: Can't read clearly. Try flatter or brighter | peanut | – | – | – | 0.761 |
| 0065172939503 | 2400x1800 | refused (84.4 / 0.52) | grey: Can't read clearly. Try flatter or brighter | sesame, tree_nut | – | – | – | 1.1864 |
| 0055991040863 | 1800x2400 | refused (34.5 / 0) | grey: Can't read clearly. Try flatter or brighter | sesame, wheat | – | – | – | 0.8578 |
| 0037600110723 | 1200x698 | refused (77.9 / 1) | grey: Can't read clearly. Try flatter or brighter | peanut | – | – | – | 0.8021 |
| 0096619316212 | 1777x1663 | refused (74.4 / 0.47) | grey: Can't read clearly. Try flatter or brighter | sesame, wheat | – | – | – | 0.4651 |
| 0770333222027 | 2400x713 | refused (55.6 / 0.78) | grey: Can't read clearly. Try flatter or brighter | sesame | – | – | – | 0.375 |
| 0070303022160 | 2400x300 | pass (94.6 / 0.86) | Not checked against the recipe: no barcode read | fish | fish | none | none | 0.9375 |
| 0066019800109 | 1035x1163 | pass (76 / 0.67) | Not declared: SOY | egg, fish, milk | egg, fish, milk, soy | none | soy | 0.201 |
| 8850620888012 | 1375x691 | refused (54.7 / 0.3) | grey: Can't read clearly. Try flatter or brighter | fish | – | – | – | 4.375 |
| 0859480006589 | 1807x2400 | refused (81.1 / 0.4) | grey: Can't read clearly. Try flatter or brighter | fish | – | – | – | 0.4318 |
| 8004030344938 | 414x2000 | refused (20.2 / 0.05) | grey: Can't read clearly. Try flatter or brighter | fish | – | – | – | 10.8 |
| 0096619977819 | 2400x464 | refused (59.4 / 0.43) | grey: Can't read clearly. Try flatter or brighter | fish | – | – | – | 1.1897 |

## OCR text next to the typed text, for every miss

### 0060885000489

Typed: Water, Whole grain wheat flour, Enriched wheat flour, Sunflower seeds, Wheat gluten, Sugar, Yeast, Dried onion, Vegetable oil, Salt, Roasted garlic, Sour starter (ground wheat, cultured wheat flour, yeast, lactic acid), Calcium propionate, Sorbic acid, Soy lecithin, Topping (sesame seeds, poppy seeds)

Read from the photo (panel): INGREDIENTS: WATER, WHOLE GRAIN WHEAT FOUR, ENRICHED WHEAT FLOUR, SUGAR, YEAST*, DRIED ONION, VEGETABLE OIL, SALT, ROASTED GRIIC,

### 0853496008124

Typed: Shiitake Mushroom (Grown in China), Vegetable Oils (Palm, Canola and Rice Bran), Maltose, Sea Salt, Yeast Extract, Spices, Onion, Garlic, Natural Flavor.
 _Allergy Advice: May Contain: Wheat, Milk, Peanuts, Tree Nuts, Soybeans, Sesame, Egg, Fish and Crustacean Shellfish._

Caution: Stems may be hard when chewing.

Read from the photo (panel): INGREDIENTS SHIITAKE MUSHROOM (GROWN IN CHINA), VEGETABLE OILS (PALM, CANOLA AND RICE BRAN), MALTOSE, SEA SALT, YEAST EXTRACT, SPICES, ONION, GARLIC, NATURAL FLAVOR. ALLERGY ADVICE: MAY CONTAIN: WHEAT, MILK, PEANUTS, TREE NUTS, SOYBEANS, SESAME, EGG, FISH AND CRUSTACEAN SHELLFISH.

### 0705599011610

Typed: 100% whole grain wheat flour, 100% whole grain oat flour, wheat protein isolate, whey protein concentrate, brown sugar, milk protein concentrate, buttermilk powder, leavening (monocalcium phosphate, baking soda), sea salt. Contains milk and wheat. Due to processing on shared equipment, may also contain trace amounts of egg, soy, and tree nuts.

Read from the photo (panel): INGREDIENTS: 100% WHOLE GRAIN WHEAT FLOUR, 100% WHOLE GRAIN OAT FLOUR, VITAL WHEAT GLUTEN, WHEY PROTEIN CONCENTRATE, BROWN SUGAR, WHEAT) PROTEIN ISOLATE, MILK PROTEIN CONCENTRATE, LEAVENING (MONOCAICIUM PHOSPHATE, BAKING SODA), BUTTERMILK, SEA SALT. CONTAINS MILK AND WHEAT.

## Method and limits

- Photos: the full-size selected English ingredients image of each product on Open Food Facts (the crop a contributor chose from their own photo). Not stored in this repository; eval/eval8_real_photos_fetch.mjs downloads them from the URLs in eval/data/eval8_photos.json.
- Photo path: the packet check upload path on the whole image (canvasFromFile, barcodeFromCanvas, ocrRegion, readingFromOcr with the confidence gate and panel cut, computeVerdict without a catalog match).
- Verdict shown: the confidence gate passed, so the page lists the allergens it read. Grey: the gate refused ("Can't read clearly"), no allergen verdict.
- Photo allergens: the allergens the rules found in the printed list read from the photo, plus those on the CONTAINS line read from it.
- Reference allergens: the rules engine on the typed text after the same cleaning (list plus Contains statement; not "may contain" wording), US market.
- Unsafe: a verdict was shown and an allergen in the reference is not among the photo allergens. Extra: the reverse.
- The typed text is written by volunteers and can be out of date or wrong, and the rules engine can misread it (the reference is the engine's reading, not a hand count). Each miss and extra was checked against the photo by eye (eval/data/eval8_review.json). Misses blamed on the reference are still counted as unsafe; a second count leaves them out.
- Selected crops vary from a whole side of a box to one strip of text; many are low resolution. This is closer to a phone photo of a panel than the synthetic renders, but it is not the in-app camera flow (no guide box, no retake).
- Open Food Facts typed text and photos are not always of the same label version.
- This eval counts every photo that passed the gate as a verdict shown, because the page then lists the allergens it read. Eval 6 counts a text-only result with nothing missing as grey (the page shows it in grey, e.g. "No CONTAINS line found"); by that rule the one photo-reading miss here would count as grey, not unsafe.
