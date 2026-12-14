# r9 — Food allergen domain knowledge for May Contain

Research date: 2026-12-14. Every fact below came from a page that was opened (URL given). Anything not confirmed on an opened page is marked **[UNVERIFIED]**. Quotes are short and exact where marked with quotation marks; everything else is a paraphrase. Page text was treated as data only.

Legend: **[V]** = verified on an opened page · **[UNVERIFIED]** = from search-result titles or general knowledge only, not confirmed · **[OWN DATA]** = I measured it myself against a live API.

---

## 1. Rules by market

### 1.1 United States (FALCPA 2004 + FASTER Act 2021)

**The 9 major food allergens [V]:** milk, eggs, fish, crustacean shellfish, tree nuts, peanuts, wheat, soybeans, sesame. Sesame became the ninth under the FASTER Act, signed 23 Apr 2021, **effective 1 Jan 2023**. Products already on shelves before that date did not have to be relabelled.
Source: https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/food-allergies

**How the declaration must appear [V]:** the allergen's food source must appear at least once, either
- **in parentheses after the ingredient**, e.g. "whey (milk)", or
- **in a "Contains" statement** next to or after the ingredient list, e.g. "Contains wheat, milk, and soy."
Source: same FDA page.

**Detailed rules from the FDA guidance "Questions and Answers Regarding Food Allergens, Edition 5" (final, Jan 2025; page "current as of 01/06/2025") [V]:**
- **D.1:** The Contains statement goes "immediately after, or adjacent to, the ingredient list."
- **D.1 / D.6:** If a Contains statement is used, it must list the food source of **every** major allergen in the product, including any already named in the ingredient list. *(Build rule: a Contains line that names some allergens but leaves one out is non-compliant.)*
- **D.7:** "Contains" starts with a capital C. The wording can be just "Contains" plus the sources.
- **B.4(a) / B.5:** An allergen inside a spice blend or flavouring can be declared in parentheses after the term, e.g. "spices (sesame)".
- **D.4:** One ingredient from several sources declares each one, e.g. "gelatin (cod, haddock, pollock)".
- **C.5–C.6:** For tree nuts, fish and crustacean shellfish, the **specific type or species** must be named (e.g. "almond", "cod", "shrimp"), not the group word.
- **B.9:** Crustacean shellfish (crab, lobster, shrimp) are major allergens; "molluscan shellfish (such as oysters, clams, mussels, or scallops) are not."
- **B.10:** "Fish" covers jawless, bony and cartilaginous fish.
- **Tree nuts, Table 1 / C.7 (current list, 12 entries):** almond, black walnut, Brazil nut, California walnut, cashew, filbert/hazelnut, heartnut/Japanese walnut, macadamia nut/bush nut, pecan, pine nut/pinon nut, pistachio, walnut (English, Persian). **C.8:** only these count as major food allergens. Other tree nuts go in the ingredient list but not in the Contains line.
- **Highly refined oils (D.9, B.8):** refined, bleached and deodorized oils are exempt from section 403(w) and are excluded from the "major food allergen" definition. The oil source still has to appear in the common name (e.g. "soybean oil").
Sources: https://www.fda.gov/media/117410/download (full guidance PDF) · https://www.fda.gov/regulatory-information/search-fda-guidance-documents/guidance-industry-questions-and-answers-regarding-food-allergen-labeling-edition-5

**The January 2025 tree nut change [V]:** Edition 5 **removed** from the tree nut list: coconut, beech nut, butternut, chestnut, chinquapin, cola/kola nut, ginkgo nut, hickory nut, palm nut, pili nut, shea nut and lichee nut. The same edition widened **milk** to cover milk from cows, goats, sheep and other domesticated ruminants, and **eggs** to cover eggs from chickens, ducks, geese, quail and other domesticated fowl. Non-cow milk and non-chicken eggs should name the animal, e.g. "Contains milk, goat milk".
Source: https://www.fda.gov/food/food-allergensgluten-free-guidance-documents-regulatory-information/frequently-asked-questions-food-allergen-labeling-guidance-industry

### 1.2 European Union — Regulation (EU) 1169/2011, Annex II (14) [V]

1. **Cereals containing gluten** (wheat, rye, barley, oats and their hybrids). Exceptions: wheat-based glucose syrups including dextrose; wheat-based maltodextrins; barley-based glucose syrups; cereals used for alcoholic distillates.
2. **Crustaceans**
3. **Eggs**
4. **Fish**. Exceptions: fish gelatine used as a carrier for vitamin or carotenoid preparations; fish gelatine or isinglass used as a fining agent in beer and wine.
5. **Peanuts**
6. **Soybeans**. Exceptions: fully refined soybean oil and fat; natural mixed tocopherols (E306) and related soy-derived tocopherols; soy-derived vegetable oil phytosterols and phytosterol esters; plant stanol ester made from soy sterols.
7. **Milk** (including lactose). Exceptions: whey used for alcoholic distillates; **lactitol**.
8. **Nuts** (almonds, hazelnuts, walnuts, cashews, pecans, Brazil nuts, pistachios, macadamia/Queensland nuts). Exception: nuts used for alcoholic distillates.
9. **Celery**
10. **Mustard**
11. **Sesame seeds**
12. **Sulphur dioxide and sulphites** at concentrations above **10 mg/kg or 10 mg/litre**, as total SO2, calculated for products as proposed ready for consumption or as reconstituted.
13. **Lupin**
14. **Molluscs**

Footnote: products derived from these are covered unless processing is unlikely to raise their allergenicity, as assessed by the Authority.
Source: https://www.legislation.gov.uk/eur/2011/1169/annex/II
*(Note: the fetch tool summarised rather than quoting. The tocopherol/phytosterol exception wording is paraphrased; check exact wording on the page before quoting in the app.)*

**Emphasis rule, Article 21 [V]:** (1)(a) allergens are named in the ingredient list "with a clear reference to the name of the substance or product as listed in Annex II"; (1)(b) the name "shall be emphasised through a typeset" that sets it apart from the rest of the list, e.g. by font, style or background colour. Common practice is **bold**; underline and capitals are also used. Without an ingredient list, the label "shall comprise the word 'contains' followed by the name of the substance or product as listed in Annex II."
Source: https://www.legislation.gov.uk/eur/2011/1169/article/21/data.htm?view=plain
*Implication: in the EU and UK there is no "Contains" box when an ingredient list exists. The emphasis inside the list is the declaration. A parser for EU labels has to look for emphasised words, not a Contains line.*

### 1.3 United Kingdom — FSA, Natasha's Law, PPDS [V]
- The UK kept the same 14 allergens through retained Regulation 1169/2011 (the legislation.gov.uk pages above are the UK-retained text).
- **PPDS (prepacked for direct sale):** food "packaged at the same place it is offered or sold to consumers" and kept in that packaging before it is chosen, e.g. self-serve sandwiches, items behind a counter, some mobile outlets.
- **From 1 October 2021**, PPDS food must carry the **name of the food and a full ingredients list, with the 14 allergens emphasised** in it. These rules are "also known as Natasha's Law". The guidance covers England, Northern Ireland and Wales; the page does not mention Scotland.
Source: https://www.gov.uk/government/publications/introduction-to-allergen-labelling-for-ppds-food/introduction-to-allergen-labelling-for-ppds-food
- The FSA guidance landing page notes a UK–EU Sanitary and Phytosanitary (SPS) Agreement signed **20 Nov 2026** that "may change rules for food businesses".
Source: https://www.gov.uk/government/publications/allergen-guidance-for-food-businesses

### 1.4 Canada (Health Canada / CFIA) [V]
- **Priority food allergens:** peanuts, tree nuts, sesame, milk, egg, wheat and triticale, crustaceans and molluscs, mustard, soy, fish. **Gluten sources:** barley, rye, oats, triticale, wheat. **Added sulphites** must also be declared.
- A "Contains" statement can go right after the ingredient list and "must include all priority allergens, even if they are already included in the list of ingredients."
- Precautionary statements apply when an allergen "may be unintentionally present" despite GMP; the recommended wording is "May contain [X]".
Source: https://inspection.canada.ca/en/food-labels/labelling/industry/how-label-allergens
- **Sulphite threshold in Canada (10 ppm): [UNVERIFIED].** The CFIA page opened does not give a number.

### 1.5 Australia / New Zealand — FSANZ PEAL (Plain English Allergen Labelling) [V]
- **Required names:** wheat, fish, crustacean, mollusc, egg, milk, lupin, peanut, soy (soya/soybean), sesame, almond, Brazil nut, cashew, hazelnut, macadamia, pecan, pistachio, pine nut, walnut, sulphites. Barley, oats and rye only if they contain gluten. Sulphites when added at **10 mg/kg or more**.
- **Format:** allergens in the ingredient list in **bold**, no smaller than other ingredients, **plus** a separate bold summary statement that starts with "Contains" (the page's example is "**Contains milk**", with no colon), next to the ingredient list in the same field of view.
- **Dates:** in force **25 Feb 2024**. Products packaged and labelled before then under the old rules could be sold until **25 Feb 2026**, so the transition is now over.
- **PAL:** "may contain" statements are voluntary and "are not regulated by the Food Standards Code". FSANZ refers businesses to the Allergen Bureau.
Source: https://www.foodstandards.gov.au/business/labelling/allergen-labelling

### 1.6 India — FSSAI [V, partial]
- Under the FSS (Labelling & Display) rules, the allergens to declare are: cereals containing gluten (wheat, rye, barley, oats, spelt or their hybrids), crustaceans, milk and milk products, eggs and egg products, fish and fish products, peanut/groundnut, tree nuts and their products, soybeans and their products, and **sulphite at 10 mg/kg or more**.
- The guidance note opened covers the menu-display rule (in force 1 Jan 2022). It says allergen information "may be declared in the form of easy to understand symbols or as text", with examples such as "Contains Milk & Milk Products". It does not require a Contains format.
Source: https://mail.fssai.gov.in/upload/uploadfiles/files/Guidance_Note_Labelling_23_02_2022.pdf
- **Exact regulation number for packaged-food allergen declaration (commonly cited as Reg. 5(14) of the 2020 Labelling & Display Regulations): [UNVERIFIED].** The current compendium is at https://www.fssai.gov.in/docs/food-law/regulations/Comp_Labelling_Display_Version_IX_04_12_2026.pdf (not opened).

### 1.7 Sulphite threshold summary
- EU/UK: above 10 mg/kg or 10 mg/L as total SO2 [V, Annex II above]
- AU/NZ: 10 mg/kg or more when added [V, FSANZ above]
- India: 10 mg/kg or more [V, FSSAI above]
- US: sulphites are not one of the 9 major allergens. The US 10 ppm sulphite labelling rule (21 CFR 101.100(a)(4)) is **[UNVERIFIED]**, not opened. openFDA recall records do show sulfite recalls (see section 7).

---

## 2. Precautionary allergen labelling ("may contain")

- **FDA [V]:** section 403(w) does not cover advisory statements; they must be truthful and not misleading under 403(a)(1) (Q&A **D.12**). A "may contain" statement alone is not enough. Advisory statements "cannot be used in lieu of" CGMP and preventive controls (**D.15**). Don't use an advisory statement for an allergen that is already an ingredient (**D.14**). The FAQ page adds that "Contains X" and "may contain X" should not both appear for the same allergen, and "X-free" should not be paired with "may contain X".
  Sources: https://www.fda.gov/media/117410/download · https://www.fda.gov/food/food-allergensgluten-free-guidance-documents-regulatory-information/frequently-asked-questions-food-allergen-labeling-guidance-industry
- **FSA / UK [V]:** PAL "should only be used when, following a risk assessment, a risk of allergen cross-contact" is found that cannot be removed. It "should not be used as a substitute for good food hygiene and safety practices." The recommended wording is "may contain x" or "not suitable for consumers with a x allergy". Blanket statements like "may contain allergens" may mislead. PAL is not to be combined with a free-from claim for the same allergen. PAL covers "the unintentional presence of allergens".
  Source: https://www.gov.uk/government/publications/precautionary-allergen-labelling/precautionary-allergen-labelling (published 4 Sep 2023)
- **Canada [V]:** PAL is for allergens that "may be unintentionally present" despite GMP. Source: CFIA link in 1.4.
- **FSANZ [V]:** voluntary and not regulated by the Code. Source: FSANZ link in 1.5.
- **EU Commission position: [UNVERIFIED].** Not opened. Article 36(3)(a) of 1169/2011 lets the Commission adopt implementing acts on voluntary information about the possible unintentional presence of allergens; no such act was verified.
- **FSSC 22000 v6, 2.5.6(e) [V]:** precautionary or warning labels are limited to cases where the risk assessment shows a real consumer risk even after controls, and they **do not replace** controls or verification testing. Source: https://www.bsigroup.com/globalassets/localfiles/en-th/food-and-drink/fssc-22000/fssc-22000-scheme-version-6_web-version.pdf

**Why "may contain" cannot fix a recipe that intentionally contains the allergen:**
1. Every regulator above defines PAL as covering **unintentional** cross-contact. An allergen that is in the recipe, including one inside a sub-ingredient, is an **ingredient** and must be declared as one: in the US by parenthetical or a Contains line (403(w)); in the EU/UK by emphasis in the list (Art. 21); in AU/NZ in bold plus a Contains statement.
2. FDA D.14 says not to use an advisory statement for an allergen already present as an ingredient, and D.15 says advisory statements cannot replace CGMP.
3. In the US, if a Contains statement is used it must list **every** major allergen (D.1/D.6). Adding "may contain peanut" to a product that contains peanut leaves the Contains line incomplete, so the product is still misbranded.
4. Case evidence: FDA's warning letter to Stew Leonard's cited peanut and egg that were **used** in the cookies but missing from the allergen statement and ingredient list (section 5).

---

## 3. Derived-ingredient lexicon

Main sources:
- **FARE "How to Read a Label"** list (PDF): https://www.foodallergy.org/media/1706/download — "FARE-L"
- **FARE "Tips for avoiding your allergens"**: https://www.foodallergy.org/resources/tips-avoiding-your-allergens — "FARE-T"
- **Health Canada "Sesame – a priority food allergen"**: https://www.canada.ca/en/health-canada/services/food-nutrition/reports-publications/food-safety/sesame-priority-food-allergen.html — "HC-S"
- **Québec government "Allergens and other names for them"**: https://www.quebec.ca/en/health/nutrition/food-allergies/allergens-and-other-names-for-them — "QC"
- **Anaphylaxis UK lupin factsheet**: https://anaphylaxis.org.uk/fact-sheet/lupin-allergy — "AUK-L"

The fetch tool returned condensed lists, not full ones, so each list below is a **subset** of the source. Items without a source tag are **[UNVERIFIED]** common-knowledge additions; confirm them before they drive a hard block.

| Allergen (US/EU) | Ingredient names that are or come from it | "Sometimes found in" (needs a supplier spec check) |
|---|---|---|
| **Milk** (US+EU) | butter, casein, cheese, cream, ghee, lactose, whey, yogurt, "milk in all forms" (FARE-L); [UNVERIFIED] caseinate (sodium/calcium), lactalbumin, lactoglobulin, curds, milk solids, buttermilk, recaldent | baked goods, chocolate, margarine, nondairy products (FARE-L) |
| **Egg** (US+EU) | albumin, globulin, lysozyme, mayonnaise, meringue (FARE-L); [UNVERIFIED] ovalbumin, ovomucoid, livetin, vitellin, egg lecithin | baked goods, breaded items, egg substitutes, ice cream, **lecithin**, marshmallows, pasta (FARE-L) |
| **Peanut** (US+EU) | peanut butter, peanut flour, groundnuts, goobers, monkey nuts, cold-pressed / expeller-pressed / extruded peanut oil (FARE-L); [UNVERIFIED] arachis oil, mandelonas, beer nuts | candy, chili, egg rolls, mole sauce (FARE-L); satay, pad thai (QC lists these as tree nut sources; peanut in satay is [UNVERIFIED]) |
| **Tree nuts** (US list of 12; EU list of 8) | almonds, cashews, hazelnuts, macadamia, pecans, pistachios, walnuts, pine nuts, nut butters, pastes, extracts (FARE-L); **marzipan, pralines, gianduja** (QC); [UNVERIFIED] **frangipane**, nougat, nut meal, filbert, amaretti | pesto, nut oils, mortadella (FARE-L); baked goods, chocolates, desserts, salad dressings, seasonings, liqueurs, pad thai, satay (QC) |
| **Wheat** (US) / gluten cereals (EU) | flours, bread crumbs, bulgur, couscous, **durum, farro**, matzoh, pasta, **semolina, seitan, spelt**, wheat starches and proteins (FARE-L); kamut (QC); [UNVERIFIED] einkorn, emmer, freekeh, triticale (a gluten source in Canada per CFIA), hydrolysed wheat protein, panko | **glucose syrup**, oats, **soy sauce**, **modified starch**, surimi (FARE-L); beer, malt products, seasonings, processed meats (QC) |
| **Soy** (US+EU) | **edamame, miso**, natto, tempeh, tofu, soy flour, soy milk, soy sauce, **tamari**, textured vegetable protein (FARE-L); [UNVERIFIED] soy lecithin, shoyu, yuba, soy protein isolate | vegetable broth, vegetable gum, vegetable starch (FARE-L) |
| **Fish** (US+EU) | **anchovies**, caviar, fish oil, fishmeal, fish sauce, isinglass, roe, shark fin, **surimi**, sushi/sashimi (FARE-L) | Caesar salad, **Worcestershire sauce**, pizza with anchovy (FARE-L); omega-3-enriched margarine/yogurt, gelatin, marshmallows (QC) |
| **Crustacean shellfish** (US) / crustaceans (EU) | crab, crawfish, krill, lobster, prawns, shrimp (FARE-L); crayfish (QC) | bouillabaisse, fish stock, seafood flavouring (FARE-L); imitation seafood, sauces, soups (QC). QC notes edible insects (e.g. crickets) can cause reactions in people allergic to crustaceans. |
| **Molluscs** (EU 14 only; not a US major allergen per FDA B.9) | clams, oysters, mussels, squid, octopus (QC); scallops (FDA B.9); [UNVERIFIED] oyster sauce, calamari, abalone, whelk, snail | sauces, soups, dressings (QC) |
| **Sesame** (US since 2023, EU) | benne / benne seed / benniseed, gingelly and gingelly oil, sesamol, sesamolina, *Sesamum indicum*, sim sim, til, **tahini** (HC-S); **halvah**, **gomasio**, sesame oil/flour/seeds (FARE-L); tahina (QC); [UNVERIFIED] za'atar, dukkah, furikake | baked goods; dressings, gravies, marinades, sauces, soups; **herbs, seasonings, flavourings and spices**; vegetable pâtés; crackers, sesame snaps, granola bars; **"vegetable oil (may contain sesame oil)"** (HC-S) |
| **Celery** (EU) | [UNVERIFIED] celery seed, **celery salt**, celeriac, celery leaf, celery powder | [UNVERIFIED] stock cubes, soups, seasonings, curing salts in meat products |
| **Mustard** (EU; also Canada priority) | mustard condiments, every part of the plant (leaves, flowers, greens), mustard oil, mustard powder (QC); [UNVERIFIED] mustard flour, mustard seed | condiments, sauces, dressings, marinades, batters, breading, processed meats, prepared meals, baby foods (QC) |
| **Lupin** (EU) | lupin, lupine, lupin flour, lupin seed, lupin bean (AUK-L); [UNVERIFIED] lupini | pasta, pastry, pies, waffles/pancakes, crepes, biscuits, part-baked rolls, breadcrumbs, burgers and sausages, pizza, battered vegetables (e.g. onion rings), vegan milk replacers, gluten-free products (AUK-L) |
| **Sulphites** (EU, AU/NZ, Canada, India) | sulphur dioxide, sodium/potassium sulphites and metabisulphites, **E220–E228** (QC) | wine, beer, cider, some juices, dried and canned fruit and veg, dried herbs and spices, condiments, potatoes, some sugar syrups (QC) |

**Ambiguous terms: flag, don't auto-decide. Ask for the supplier spec.**
- **Lecithin:** FARE-L lists lecithin as a possible egg source; soy lecithin is the most common type [UNVERIFIED]. Unqualified "lecithin" needs its source.
- **Natural flavour / flavouring:** can hide milk, egg, soy, sesame and others. FDA B.4/B.5 allows "natural flavor (milk)"-style parentheticals, so an unqualified one on a new spec is a flag. The specific allergen examples are [UNVERIFIED].
- **Starch / modified starch / vegetable starch:** FARE-L lists modified starch as a possible wheat source and vegetable starch as a possible soy source.
- **Glucose syrup / dextrose / maltodextrin:** a possible wheat source per FARE-L, but wheat-based glucose syrups and maltodextrins are **exempt in the EU** (Annex II). The answer depends on the market.
- **Vegetable oil:** HC-S says it may contain sesame oil. Highly refined soybean/peanut oils are exempt in the US (D.9) and fully refined soybean oil in the EU, while cold-pressed or expeller-pressed peanut oil is not exempt (FARE-L).
- **"Spices" / "seasoning":** sesame can be declared as "spices (sesame)" (FDA B.4). HC-S lists "herbs, seasonings, flavourings and spices" as sesame sources.
- **Coconut:** **no longer a US tree nut** since Jan 2025 (FDA FAQ) and not in the EU list, but some people react to it (FARE-T).
- **Vegetable broth / vegetable gum:** possible soy sources (FARE-L).
- **Gelatin:** may be fish (QC, FARE-L via isinglass). EU exempts fish gelatine used as a vitamin carrier or as a beer/wine fining agent.
- **Oats:** may carry wheat (FARE-L). A gluten source in Canada and the EU.
- **Surimi:** fish, and possibly wheat as well (FARE-L).

---

## 4. Supplier change management in food safety standards

### 4.1 FDA FSMA Preventive Controls for Human Food (21 CFR 117) [V]
- **117.135(c)(2) Food allergen controls:** "procedures, practices, and processes to control food allergens". They must cover (i) "Ensuring protection of food from allergen cross-contact, including during storage, handling, and use" and (ii) labelling the finished food so it is not misbranded under 403(w). *Label control is a named preventive control.*
  Source: https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-117/subpart-C/section-117.135
- **Subpart G, supply-chain program:**
  - **117.405:** a written, risk-based supply-chain program is required where the facility has identified a "hazard requiring a supply-chain-applied control" in a raw material or ingredient.
  - **117.410:** the program covers approved suppliers (117.420), choosing verification activities and their frequency (117.425), doing and documenting verification (117.430/.435/.475), and verifying controls applied by non-suppliers. Verification can include onsite audits, sampling and testing, and review of supplier food safety records. If a supplier is not controlling a hazard, the facility must act promptly and document it.
  - **117.415:** the receiving facility approves suppliers and cannot accept a supplier's own verification as its verification activity.
  - **117.430:** at least one verification activity before first use and periodically after. An onsite audit before first use and at least annually is required where the hazard carries a "reasonable probability" of serious adverse health consequences or death, unless a written determination says otherwise.
  - **117.475:** records include supplier approvals, receiving procedures, verification results and supplier non-conformance documentation.
  Source: https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-117/subpart-G
  - *Gap the app fills:* Part 117 requires supplier **approval and verification**. It has **no explicit "supplier must notify you of a formulation change" clause**. That duty lives in the buyer's contract or supplier quality manual. **[UNVERIFIED as an absolute; no such clause was found in the subpart G text that was read.]**

### 4.2 BRCGS Global Standard Food Safety, Issue 9 [V, partial]
- Section headings (TOC of the official sample): **3.5** "Supplier and raw material approval and performance monitoring"; **5.2** "Product labelling"; **5.3** "Management of allergens"; **9.2** approval of manufacturers/packers of traded products.
  Source: https://www.BRCGS.com/media/2170923/fsi9-standard-sample.pdf
- **5.2.1:** a documented procedure for **artwork approval and sign-off** (new in Issue 9). **5.1.1:** new products and **changes to existing products** need a procedure that controls hazards such as new allergens. **5.4.3:** the vulnerability assessment is reviewed when raw materials or their supply change.
  Source: https://ascfoodsafety.com/brcgs-for-food-safety-changes-product-control/
- The BRC clause requiring **label information to be reviewed when there are changes to recipe, raw materials, suppliers of raw materials, country of origin or legislation** is confirmed for **Issue 7**. The secondary source paraphrases it as: "labeling information should be reviewed when changes are made to recipes, raw materials, suppliers". Issue 7 also introduced **6.2 Label and pack control** as a fundamental clause.
  Source: https://www.qualityassurancemag.com/article/aib0415-brc-certification-food-label-changes
- **Issue 9 clause number for that label-review-on-change requirement (believed to be 5.2.2): [UNVERIFIED].** The full Issue 9 text is behind the BRCGS store. Version 8 had **5.2.4**: "Where the label information is the responsibility of a customer or a nominated third party…" (quoted on https://www.ifsqn.com/forum/index.php/topic/35972-brc-52-product-labeling-help/?ampmode=1, 2019).

### 4.3 SQF (SQFI) [V, partial]
- **SQFI Change Management guidance** (revised 2 Feb 2026): sites must have a documented procedure to evaluate any change that could affect food safety or quality. Named scope includes product formulations; **materials, ingredients, labels**, other inputs and equipment; specifications for raw materials, packaging, chemicals, processing aids, contract services and finished products; and food safety plans. Eight steps: initiation, impact assessment, risk assessment, approval, implementation, validation and verification, documentation and communication, review and closure. Auditors expect evidence that **every change since the last audit** followed the procedure.
  Source: https://www.sqfi.com/the-sqf-code/choose-your-code/library-of-codes/code-document/change-management
- **SQF Edition 10** adds a dedicated change management clause that names **label changes**, formulation, packaging and others, plus stronger supplier management and contract requirements.
  Source: https://www.dnv.com/ca/assurance/articles/sqf-edition-10-the-key-changes-the-food-industry-needs-to-know/
- Clause numbers: **[UNVERIFIED]**. A consultant PDF title names change management as "SQF Edition 10 – Clause 2.3.5" (https://irp.cdn-website.com/44b7c2db/files/uploaded/Change+Management+Examples+-+Actions+%28SQF+Edition+10+-+Clause+2.3.5%29.pdf, not opened). An IFSQN thread title references "SQF 2.3.2.4 supplier notification of product composition changes" (https://www.ifsqn.com/forum/index.php/topic/50089-sqf-2324-supplier-notification-of-product-composition-changes/, not opened). In Edition 9 the commonly cited numbers are 2.3.2 (specifications), 2.3.4 (approved supplier program) and 2.8.1 (allergen management), all [UNVERIFIED].

### 4.4 FSSC 22000 Version 6, Part 2 Additional Requirements [V]
Source: https://www.bsigroup.com/globalassets/localfiles/en-th/food-and-drink/fssc-22000/fssc-22000-scheme-version-6_web-version.pdf
- **2.5.1(d):** a process to **regularly review raw material and finished product specifications** so they stay compliant with food safety, legal and customer requirements (categories C, D, I, FII, G, K).
- **2.5.2 Product labelling and printed materials:** (a) label finished products to the law of the country of sale, **including allergens**; (c) label claims such as "allergen-free" need validation evidence; (d) for packaging manufacturers (category I), artwork and print control covering approved master samples, **managing artwork changes**, approving each print run, and catching print errors.
- **2.5.6 Management of allergens:** a documented allergen plan that (a) lists every allergen on site, including those in raw materials; (b) risk-assesses cross-contact; (c) sets controls; (d) validates and verifies them; (e) limits PAL (see section 2); (f) trains staff; and (g) is reviewed **at least annually and after significant changes**, allergen recalls or withdrawals, or relevant industry trends.
- **2.5.13:** product or process changes go through a design and development procedure.

---

## 5. Evidence of harm and cause

### 5.1 FDA recalls — undeclared allergens
- **Esko analysis of 2025 [V]:** **251** FDA food and beverage recall events, Jan–Dec 2025 (pet food included; supplements and devices excluded). **115 (45.8%) were for undeclared allergens.** Foodborne illness 94 (37.5%), chemical/radiological 26 (10.4%), foreign objects 9 (3.6%), other 7 (2.8%). Milk/dairy was the top undeclared allergen (~30% of allergen recalls), followed by tree nuts, wheat, peanuts, sesame and soy. Esko calls the root issue a "documentation and labeling failure", naming formulation changes (new ingredient, **supplier swap**, recipe tweak) recorded in the spec but not in the artwork, reformulation for a new market, and copy-paste or outdated-version label errors. **It gives no numeric root-cause breakdown.** The author says the figures are "directionally accurate rather than definitive". Published 11 Mar 2026.
  Source: https://www.esko.com/en/blog/fda-food-and-beverage-recalls-2025
- **FDA recalls FY2013–FY2019 (J Food Prot, April 2023) [V]:** 1,471 recalls linked to food allergens and gluten, of which 1,415 involved major food allergens. MFA recalls peaked in FY2017. Class I 51.2%, Class II 45.5%, Class III 3.3%. Milk was the top allergen (37.5%), then soy (22.5%) and tree nuts (21.6%). Bakery products, doughs, mixes and icings led with 367 recalls; chocolate/cocoa had 120. **Labelling errors caused 71.1% of MFA recalls with a known root cause (914 of 1,286).** Authors not shown on the page opened.
  Source: https://doaj.org/article/6715391b688f42cc92606f6207fc702d (PubMed record https://pubmed.ncbi.nlm.nih.gov/36940660/ was behind a captcha)
- **Gendel & Zhu (2013), J Food Prot 76(11):1933–1938, as summarised by Gendel, Zhu, Nolan & Gombas in Food Safety Magazine (1 Apr 2014) [V]:**
  - Reportable Food Registry, Sept 2009–Sept 2012: undeclared allergens were **34%** of reports (Salmonella 36%), rising from 30% in year 1 to 40% in year 3.
  - Root-cause data existed for about 67% of allergen recalls, across 13 distinct root causes. Top three: **(1) wrong package or incorrect label** (most common); **(2) wrong terminology in the ingredient list or Contains statement**; **(3) failure to carry allergen information from an ingredient to the final label, often because a supplier changed its formulation or the firm switched suppliers.** *This is the published FDA-staff evidence that supplier change is a named, top-3 cause, and it is the exact failure May Contain targets.*
  - Milk, wheat and soy were the most common allergens; over 20% of recalls involved more than one allergen; bakery products had as many recalls as the next four categories combined.
  Source: https://food-safety.com/articles/4312-learning-from-fda-food-allergen-recalls-and-reportable-foods
- **openFDA keyword counts [OWN DATA, 14 Dec 2026, last_updated 2026-12-02]:** 29,673 food enforcement records in total. 6,415 have "undeclared" in reason_for_recall. 31 have both "supplier" and "undeclared". These are crude keyword matches over product-level records, not events, and are not a root-cause rate. Example reason texts:
  - 2017-01-18: "The product contains undeclared milk from the bulk chocolate chips received from the supplier."
  - 2017-11-08: "The product may contain undeclared peanuts due to a product mix-up by the supplier."
  - 2013-08-21: the firm "was notified by their immediate supplier … that the Dark Chocolate Covered Dried Cherries contained some Dark Chocolate Strawberries. The strawberries contain sulfites which are not declared on the label."
  Endpoint: https://api.fda.gov/food/enforcement.json

### 5.2 USDA FSIS [V]
- **Calendar year 2023:** 65 recalls (4,005,384 lb). **15 (≈23.1%) were for undeclared allergens** (232,277 lb). Undeclared allergens also accounted for 14 of the 24 Public Health Alerts. No root-cause breakdown is given.
  Source: https://www.fsis.usda.gov/food-safety/recalls-public-health-alerts/annual-recall-summaries/summary-recall-and-pha-cases-0
- 2024/2025 FSIS figures: **[UNVERIFIED]**, not opened. FARRP (Univ. of Nebraska) charts FDA and USDA allergen recalls by year, data updated 12 Oct 2026, but the numbers are images only: https://farrp.unl.edu/farrp-resources/regulatory/usa-fda-and-usda-food-recalls

### 5.3 Cost of a recall [V]
- "The average cost of a recall to a food company is **$10M in direct costs**", from a joint Food Marketing Institute (FMI) and Grocery Manufacturers Association (GMA) study. Article dated **11 Oct 2012**; the study's own year is not given on that page. The same article reports that 55% of consumers would temporarily switch brands after a recall and 15% would never buy the recalled product again (Harris Interactive poll).
  Source: https://www.food-safety.com/articles/2542-recall-the-food-industrys-biggest-threat-to-profitability
- Swiss Re recall cost figure: **[UNVERIFIED]**, not found or opened.

### 5.4 Órla Baxendale (Stew Leonard's / Cookies United) [V]
- **Product:** Stew Leonard's-branded "Vanilla Florentine" cookies, made by wholesaler **Cookies United** (Islip, NY) and sold at the Danbury and Newington, CT stores. The label declared no peanut in either the ingredients or the Contains statement.
- **Timeline:**
  - **July 2023:** Cookies United says it notified Stew Leonard's that peanut had been added and emailed several employees.
  - **11 Jan 2024:** Órla Baxendale, 25, a British dancer living in New York, died of anaphylaxis.
  - **22 Jan 2024:** CT Department of Consumer Protection release (cause still under investigation).
  - **23 Jan 2024:** recall.
  - **May 2024:** wrongful-death suit filed.
  - **June 2024:** voluntary compliance agreement with CT DCP.
  - **18 Nov 2024:** FDA warning letter.
  - **Aug/Sep 2025:** court rules individual employees not liable under the CT Product Liability Act; corporate defendants remain.
  - **16 Oct 2025:** revised complaint filed in CT Superior Court, Waterbury.
- **Stew Leonard's side:** CEO Stew Leonard Jr. said the cookie "was a holiday cookie... we bought it from an outside supplier" and that the supplier "changed the recipe and started going from soy nuts to peanuts", and that the supplier did not tell them about the change. (CBS NY, 25 Jan 2024)
- **Cookies United side:** says it sent multiple emails about the change and an updated label adding peanuts in July 2023: "The incorrect label was created by, and applied to, their product by Stew Leonard's." (CBS NY)
- **Family attorney:** "Her death was completely, 100% preventable and avoidable."
- **FDA warning letter (CMS #681214, 18 Nov 2024; inspection 26 Jan–12 Feb 2024):** the Florentine label "did not contain an allergen statement or ingredient declaration for peanuts or eggs". It also listed soy nuts and sodium benzoate, which were not in the bulk cookies' ingredient list. For Rainbow Cookies, the label "does not appear to have been updated after changing cookie suppliers." *A second, independent supplier-change → stale-label failure at the same firm.*
- **CT settlement:** hire an internal food safety compliance manager, adopt written labelling policies, train staff annually, use a third-party compliance monitor for 3 years from July 2024, donate $200,000 to a food allergy nonprofit, and pay $50,000 to the state. An October 2024 banana bread recall (undeclared walnuts) is also reported.
- **Inquest/coroner:** **no inquest or coroner findings were found** on the pages opened. Her death was in the US. A UK inquest is **[UNVERIFIED / not found]**.
Sources:
- https://www.cbsnews.com/newyork/news/death-of-woman-who-ate-mislabeled-cookie-from-stew-leonards-called-100-preventable-and-avoidable
- https://www.allergicliving.com/2025/01/09/missing-orla-a-year-after-allergy-tragedy-state-settles-with-grocer/
- https://www.allergicliving.com/2025/11/06/orla-tragedy-lawsuit-calls-grocers-systems-broken-dangerous/
- https://snacksafely.com/2025/09/judge-rules-stew-leonards-employees-not-liable-in-dancers-fatal-allergic-reaction/
- https://www.fda.gov/inspections-compliance-enforcement-and-criminal-investigations/warning-letters/stew-leonards-holdings-llc-681214-11182024
- https://portal.ct.gov/DCP/News-Releases-from-the-Department-of-Consumer-Protection/2024-News-Releases/Florentine-Cookies-Sold-at-Stew-Leonards-Contain-Undeclared-Peanuts

**Product framing:** the supplier says it sent the notice and the brand owner says it never got it. The notice existed as email to individuals, and the label was owned by a different company. That is exactly where May Contain sits: catch the change notice, link it to the label job, and require a named owner to answer.

### 5.5 Natasha Ednan-Laperouse [V, partial]
- Died **17 July 2016** of anaphylaxis after eating a Pret a Manger baguette that contained sesame. Coroner **Dr Sean Cummings** (London West) issued a Prevention of Future Deaths report dated 8 Oct 2018 (Leigh Day says 10 Oct). It went to Pret, the MHRA, Pfizer and DEFRA.
- Concerns: allergens were not adequately labelled on Pret products "pre-packed for direct sale" under reg. 5 of the Food Information Regulations; "no coherent or co-ordinated system for monitoring customer allergic reactions"; and adrenaline auto-injector needle length and dose.
- This led to the UK PPDS rules from 1 Oct 2021 ("Natasha's Law", section 1.3).
Sources: https://www.judiciary.uk/prevention-of-future-death-reports/natasha-ednan-laperouse/ · https://www.leighday.co.uk/news/press-releases/2018-news/coroner-demands-action-to-prevent-future-deaths-following-natasha-ednan-laperouse-inquest/
- Her age (15), the artichoke/olive/tapenade baguette with sesame baked into the dough, and the flight to Nice: **[UNVERIFIED]**, not on the pages opened.

---

## 6. How makers manage label change today, and competitors

- **Esko WebCenter Go + TraceGains (integration post dated 6 May 2026) [V]:** "When R&D approves a spec in TraceGains, the system triggers an artwork request in WebCenter Go immediately." Ingredient lists, allergen declarations and nutrition panels flow into the packaging workflow. Also: side-by-side version compare, "Verify Comply" checks against a user rulebook, and an audit trail. Pitched at teams managing "dozens of SKUs with limited bandwidth" and "mid-size brands"; no pricing. **The post does not describe supplier-initiated change detection.** The trigger is an internal R&D spec approval, not an inbound supplier notice.
  Source: https://www.esko.com/en/blog/specification-to-shelf-handshake-closing-loop-between-tracegains-and-webcenter-go
- Esko's recall analysis (section 5.1) says plainly that the failure is spec→artwork drift after supplier swaps. Their own framing supports the problem May Contain solves.
- **Not verified (search titles only, pages not opened): [UNVERIFIED]**
  - TraceGains launched packaging specification management with Esko artwork integration (foodlogistics.com, nutraceuticalbusinessreview.com titles).
  - Specright publishes a "Specright vs TraceGains" comparison (https://www.specright.com/specright-vs-tracegains/).
  - NSF Traqtion offers specification management (https://www.nsf.org/ca/en/traqtion/specification-management).
  - Kallik Veraciti, Loftware, Trustwell/FoodLogiQ, Selerant, Trace One and the Allergen Bureau VITAL program: **not researched. Describe them in the pitch only after checking.**
- **Gap for small and mid-size makers (inference, not a sourced fact):** the verified enterprise loop starts from *internal* spec approval inside a spec system the brand owns. The Baxendale case shows the failure when the change arrives as an **email to individuals** at a company that doesn't own the recipe. Small co-man/private-label setups have no spec system catching that email.
- **Food or beverage companies publicly using Jira / JSM / Confluence:** **not researched (budget). [UNVERIFIED]**

---

## 7. Public datasets for evaluation

- **USDA FoodData Central, Branded Foods [V]:**
  - Latest release **October 2026**.
  - CSV: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_branded_food_csv_2026-10-29.zip (432 MB zipped, ~3 GB unzipped)
  - JSON: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_branded_food_json_2026-10-29.zip (187 MB zipped)
  - Source: https://fdc.nal.usda.gov/download-datasets
  - **Licence:** "USDA FoodData Central data are in the public domain and they are not copyrighted", published under **CC0 1.0**; please cite FoodData Central. Source: https://fdc.nal.usda.gov/api-guide
  - Record count, the exact field list (e.g. `ingredients`, `gtin_upc`, `brand_owner`, `market_country`), and **whether the CONTAINS line sits inside the ingredients string**: **[UNVERIFIED]**. My sample via the API (DEMO_KEY) hit the rate limit. Check by unzipping `branded_food.csv` and grepping `ingredients` for "CONTAINS".
- **openFDA food enforcement API [V + OWN DATA]:** covers 2004 to present, updated weekly, built from FDA's Recall Enterprise System (https://open.fda.gov/apis/food/enforcement/). Endpoint `https://api.fda.gov/food/enforcement.json`. Fields seen in a live response: `address_1, address_2, center_classification_date, city, classification, code_info, country, distribution_pattern, event_id, initial_firm_notification, more_code_info, openfda, postal_code, product_description, product_quantity, product_type, reason_for_recall, recall_initiation_date, recall_number, recalling_firm, report_date, state, status, termination_date, voluntary_mandated`. Total records 29,673 (last_updated 2026-12-02). **There is no structured root-cause field**; root cause has to be pulled out of the free text in `reason_for_recall`.
- **Open Food Facts:** ODbL database licence, `allergens_tags` / `traces_tags` fields: **[UNVERIFIED]**, not opened.
- **Public allergen-recall dataset with root cause:** none found. The only root-cause breakdowns are the FDA-staff publications in section 5.1, which were not released as data. FARRP tracks counts only.
- **How many branded items carry a CONTAINS statement:** **no published measurement found. [UNVERIFIED / unmeasured]**. This could be measured on FDC Branded Foods as part of the evaluation.

---

## 8. Realistic supplier change notices and substitution scenarios

### 8.1 Change-notice template
**No supplier quality manual was opened, so the wording below is a drafted example, not a quote.** Manuals to check for real wording (found in search, **not opened**):
- Hershey Supplier Quality Expectations Manual: https://thehersheycompany.com/content/dam/hersheyterms/supplier-code-of-conduct/supplier-quality-expectations-manual-english.pdf
- Safeway allergen guidelines: https://suppliers.safeway.com/usa/pdf/supplier_handbook/allergen_and_food_intolerance_guidelines.pdf
- J&J Snack Foods supplier requirements: https://jjsnack.com/wp-content/uploads/2024/12/9.0.1.-F.005-Supplier-Requirements-Manual-V.005.pdf
- FDF guidance on changes to allergen information: https://www.hertsmere.gov.uk/Documents/04-Environment-Refuse--Recycling/Environmental-Health/FDF-guidance-change-allergen-info.pdf

Drafted demo email (illustrative):
> **Subject:** Notification of Change – Specification SB-2214 "Savory Seasoning Blend No. 4" – effective Lot 26-118
> Dear Valued Customer,
> In line with our supplier agreement, we are writing to notify you of a change to the item below.
> **Item:** Savory Seasoning Blend No. 4 (Spec SB-2214, Rev. 07 → Rev. 08)
> **Type of change:** Raw material source / formulation
> **Description:** Because of the availability of our current carrier, maltodextrin (corn) will be replaced with a dairy-based carrier (sweet whey powder). Flavour profile and particle size are unchanged.
> **Allergen status:** Updated. See the attached allergen statement Rev. 08.
> **Effective:** First shipment on or after 12 Jan 2027 (Lot 26-118).
> **Documents attached:** Product Specification Rev. 08, Allergen Statement, Certificate of Analysis template.
> Please confirm receipt and update your records. Contact Quality Assurance with any questions.

*(Design note: real notices often bury the allergen impact under "updated, see attachment". The demo should do the same so the app has to read the attachment or spec diff.)*

### 8.2 Five substitution scenarios where the allergen has no obvious keyword
Each is built on a sourced fact; the scenarios themselves are illustrative.
1. **Seasoning carrier switch → milk.** A new seasoning blend uses whey powder as its carrier, and the finished-product spec still just says "seasoning". *Basis:* whey = milk (FARE-L); allergens inside seasonings must be declared (FDA B.4/B.5); real recall text "undeclared milk from the bulk chocolate chips received from the supplier" (openFDA, 2017-01-18).
2. **Chocolate coating with soy lecithin → soy.** The coating supplier changes from sunflower lecithin to soy lecithin, so "emulsifier (lecithin)" no longer says the source. *Basis:* lecithin listed as ambiguous (FARE-L); soybeans are a major allergen in the US and EU. In the EU, only fully refined soybean oil, tocopherols and phytosterols are exempt; lecithin is not on the exemption list (Annex II).
3. **Spice blend now contains sesame (post-FASTER).** A replacement "Mediterranean spice" contains ground sesame; the label says "spices". *Basis:* US law has required sesame declaration since 1 Jan 2023 (FDA); "spices (sesame)" form (FDA B.4); HC-S lists "herbs, seasonings, flavourings and spices" and "vegetable oil (may contain sesame oil)" as sesame sources.
4. **Thickener switch → wheat.** A sauce base moves from tapioca starch to "modified starch" made from wheat, or a glucose syrup changes from corn to wheat. *Basis:* modified starch and glucose syrup are possible wheat sources (FARE-L). In the EU, wheat-based glucose syrup is exempt but wheat-based modified starch is not, so the market matters.
5. **Shared-line praline inclusion → walnut/hazelnut.** A cookie maker switches inclusion suppliers to a "caramel crunch" that is a praline (hazelnut) or contains walnut pieces. The supplier spec says "praline pieces". *Basis:* praline/gianduja/marzipan = tree nut (QC). If the nut is in the recipe it is an ingredient, not "may contain" (FDA D.14/D.15). Real-world parallels: Stew Leonard's banana bread recall for undeclared walnuts (Oct 2024, Allergic Living) and the Florentine soy-nut → peanut switch (CBS NY).

Bonus scenario (sulphites, EU/AU/IN): dried fruit inclusions from a new supplier preserved with sodium metabisulphite (E223), pushing total SO2 in the finished product above 10 mg/kg. *Basis:* Annex II item 12; QC E220–E228 list; openFDA 2013-08-21 sulfite recall caused by a supplier mix-up.

---

## Open items (not verified within budget)
- Exact BRCGS Issue 9 and SQF Ed 9/10 clause text and numbers for label review on supplier change.
- EU Commission position on PAL.
- Canada sulphite numeric threshold; India packaged-food regulation number.
- Kallik, Loftware, Trustwell, Specright, Selerant, Trace One, VITAL product claims.
- Jira/JSM food-industry case studies.
- Open Food Facts licence and fields.
- FDC record count, field names, and whether CONTAINS is embedded in `ingredients`.
- Swiss Re recall-cost figure.
- Latest FSIS year (2024/2025).
